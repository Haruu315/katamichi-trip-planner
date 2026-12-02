import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDemoCatalog } from '../scripts/build-demo-catalog.js';
import { parseCriteria } from '../src/core/query.js';
import { searchTrips } from '../src/core/router.js';
import { createApp } from '../src/server/app.js';
import type { CatalogService } from '../src/server/toyota-fetcher.js';
import { rebaseDemoCatalogDates, resolveAssetUrl, searchCatalogPlaces } from '../src/ui/lib/client-api.js';

describe('GitHub Pages static demo mode', () => {
  const demoCatalog = buildDemoCatalog(process.cwd(), '2026-12-02T15:00:00.000Z');
  let baseUrl = '';
  let closeServer: (() => Promise<void>) | null = null;

  beforeAll(async () => {
    const mockService = {
      getCatalog: async () => demoCatalog,
      logs: () => [],
    } as unknown as CatalogService;
    const app = createApp(mockService);
    const server = await new Promise<ReturnType<typeof app.listen>>(resolveServer => {
      const s = app.listen(0, '127.0.0.1', () => resolveServer(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () => new Promise(res => server.close(() => res()));
  });

  afterAll(async () => {
    if (closeServer) await closeServer();
  });

  it('builds a valid catalog from the synthetic fixture with enriched return shops and local photos', () => {
    expect(demoCatalog.listings.length).toBe(5);
    const open = demoCatalog.listings.filter(l => !l.closed);
    expect(open.length).toBe(4);
    for (const listing of open) {
      expect(listing.returns.length).toBeGreaterThanOrEqual(2);
      expect(listing.pickup.hours.length).toBeGreaterThan(0);
      const photo = demoCatalog.photos[listing.vehicle]?.[0] ?? demoCatalog.photos[listing.series]?.[0];
      expect(photo).toBeDefined();
      expect(existsSync(resolve(process.cwd(), 'public', photo!.url.replace(/^\/+/, '')))).toBe(true);
    }
  });

  it('produces identical place suggestions in browser static mode as GET /api/places', async () => {
    for (const q of ['', '東京', '大阪', '名古屋', 'デモ新宿']) {
      const res = await fetch(`${baseUrl}/api/places?q=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
      const serverData = (await res.json()) as { places: unknown[] };
      const browserPlaces = searchCatalogPlaces(demoCatalog, q, 12);
      expect(browserPlaces).toEqual(serverData.places);
    }
  });

  it('produces identical search results in browser static mode as POST /api/search across modes', async () => {
    const queries = [
      { mode: 'cars', origin: '東京駅' },
      { mode: 'discover', origin: '東京駅' },
      { mode: 'return', origin: '東京駅', home: true },
      { mode: 'tour', origin: '東京駅', cars: 3 },
      { mode: 'destination', origin: '東京駅', destination: '大阪' },
      { mode: 'local-daytrip', origin: '東京駅' },
    ];

    for (const body of queries) {
      const res = await fetch(`${baseUrl}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(200);
      const serverJson = (await res.json()) as Record<string, unknown>;
      const criteria = parseCriteria(body);
      const browserResult = searchTrips(demoCatalog.listings, criteria, demoCatalog.pricing);
      expect(browserResult.activeListings).toBe(serverJson.activeListings);
      expect(browserResult.listings).toEqual(serverJson.listings);
      expect(browserResult.plans).toEqual(serverJson.plans);
      expect(browserResult.localDeals).toEqual(serverJson.localDeals);
    }
  });

  it('rebases demo dates forward when opened after fixture dates expire, keeping relative spans intact', () => {
    const futureToday = '2027-06-01';
    const rebased = rebaseDemoCatalogDates(demoCatalog, futureToday);
    const starts = rebased.listings.filter(l => !l.closed).map(l => l.start).sort();
    expect(starts[0]).toBe('2027-06-02');
    // Original span for first listing was 12/10 -> 12/14 (4 days)
    const first = rebased.listings.find(l => !l.closed && l.start === '2027-06-02')!;
    expect(first.end).toBe('2027-06-06');
  });

  it('resolves asset URLs cleanly for both root and GitHub Pages subpaths', () => {
    expect(resolveAssetUrl('/vehicles/prius.jpg', '/')).toBe('/vehicles/prius.jpg');
    expect(resolveAssetUrl('/vehicles/prius.jpg', '/katamichi-trip-planner/')).toBe('/katamichi-trip-planner/vehicles/prius.jpg');
    expect(resolveAssetUrl('/mark.svg', '/katamichi-trip-planner/')).toBe('/katamichi-trip-planner/mark.svg');
    expect(resolveAssetUrl('/katamichi-trip-planner/mark.svg', '/katamichi-trip-planner/')).toBe('/katamichi-trip-planner/mark.svg');
  });
});
