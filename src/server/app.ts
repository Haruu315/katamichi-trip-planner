import express, { type Request, type Response, type NextFunction } from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { searchPlaces } from '../core/geo.js';
import { parseCriteria } from '../core/query.js';
import { searchTrips } from '../core/router.js';
import { findSpotsAlongRoute, SIGHTSEEING_SPOTS } from '../core/spots.js';
import type { Point, RoadPolicy, Shop } from '../core/models.js';
import type { CatalogService } from './toyota-fetcher.js';

// Simple in-memory sliding-window rate limiter per IP
function createRateLimiter(maxPerMinute: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'local';
    const now = Date.now();
    const list = (hits.get(ip) ?? []).filter(t => now - t < 60_000);
    if (list.length >= maxPerMinute) {
      res.status(429).json({ error: 'リクエスト回数が上限に達しました。少し待ってから再度お試しください。' });
      return;
    }
    list.push(now);
    hits.set(ip, list);
    next();
  };
}

export function createApp(catalogService: CatalogService, options: { staticDir?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const apiLimiter = createRateLimiter(120);
  const refreshLimiter = createRateLimiter(4);
  app.use('/api', apiLimiter);

  app.get('/api/health', async (_req, res) => {
    const catalog = await catalogService.getCatalog(false);
    res.json({
      ok: true,
      state: catalog.state,
      fetchedAt: catalog.fetchedAt,
      listingsCount: catalog.listings.length,
      logs: catalogService.logs().slice(0, 5),
    });
  });

  app.get('/api/catalog', async (_req, res) => {
    const catalog = await catalogService.getCatalog(false);
    res.setHeader('Cache-Control', 'no-cache');
    res.json(catalog);
  });

  app.post('/api/refresh', refreshLimiter, async (_req, res) => {
    const catalog = await catalogService.getCatalog(true);
    res.json(catalog);
  });

  app.get('/api/places', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '';
    const catalog = await catalogService.getCatalog(false);
    const shops: Shop[] = [];
    const seen = new Set<string>();
    for (const l of catalog.listings) {
      if (!seen.has(l.pickup.id)) {
        seen.add(l.pickup.id);
        shops.push(l.pickup);
      }
      for (const r of l.returns) {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          shops.push(r);
        }
      }
    }
    res.json({ places: searchPlaces(q, shops, 12) });
  });

  app.post('/api/search', async (req, res) => {
    const criteria = parseCriteria(req.body);
    const catalog = await catalogService.getCatalog(false);
    const result = searchTrips(catalog.listings, criteria, catalog.pricing);
    res.json({
      criteria,
      catalogState: catalog.state,
      fetchedAt: catalog.fetchedAt,
      catalogError: catalog.error,
      ...result,
    });
  });

  app.get('/api/spots', (req, res) => {
    const rawPts = typeof req.query.points === 'string' ? req.query.points : '';
    const policy = (['express', 'mixed', 'local'].includes(String(req.query.road)) ? req.query.road : 'express') as RoadPolicy;
    const fuelPrice = Number(req.query.fuelPrice) || 175;
    const kmPerL = Number(req.query.kmPerL) || 16;
    if (!rawPts) {
      res.json({ spots: SIGHTSEEING_SPOTS });
      return;
    }
    const points: Point[] = rawPts
      .split(';')
      .map(pair => pair.split(',').map(Number))
      .filter((p): p is Point => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    res.json({ detours: findSpotsAlongRoute(points, policy, fuelPrice, kmPerL) });
  });

  if (options.staticDir && existsSync(options.staticDir)) {
    // Also serve public/vehicles directly so freshly fetched vehicle photos work immediately without rebuilding dist/web
    const publicVehiclesDir = resolve(process.cwd(), 'public/vehicles');
    if (existsSync(publicVehiclesDir)) {
      app.use('/vehicles', express.static(publicVehiclesDir, { maxAge: '7d' }));
    }
    app.use(express.static(options.staticDir, { index: false }));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(resolve(options.staticDir!, 'index.html'));
    });
  }

  return app;
}
