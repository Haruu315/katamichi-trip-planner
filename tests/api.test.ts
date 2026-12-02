import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseToyotaMainHtml } from '../src/core/toyota-parser.js';
import { createApp } from '../src/server/app.js';
import { CatalogStore } from '../src/server/db.js';
import { CatalogService } from '../src/server/toyota-fetcher.js';

describe('Express API Integration', () => {
  let store: CatalogStore;
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;

  beforeAll(async () => {
    store = new CatalogStore(':memory:');
    const html = readFileSync(resolve(process.cwd(), 'tests/fixtures/toyota-main-sample.html'), 'utf-8');
    const parsed = parseToyotaMainHtml(html, new Date().toISOString());
    store.saveSnapshot({
      fetchedAt: new Date().toISOString(),
      listings: parsed.listings,
      warnings: parsed.warnings,
      pricing: parsed.pricing,
    });
    const service = new CatalogService(store, { enabled: false, refreshHours: 6 });
    const app = createApp(service);
    await new Promise<void>(resolveReady => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolveReady();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>(r => server.close(() => r()));
    store.close();
  });

  it('serves health, catalog, places, search, and spots endpoints cleanly', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then(r => r.json()) as { ok: boolean; listingsCount: number };
    expect(health.ok).toBe(true);
    expect(health.listingsCount).toBe(5);

    const places = await fetch(`${baseUrl}/api/places?q=${encodeURIComponent('東京駅')}`).then(r => r.json()) as { places: { name: string }[] };
    expect(places.places.some(p => p.name.includes('東京駅'))).toBe(true);

    const search = await fetch(`${baseUrl}/api/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'cars', people: 2 }),
    }).then(r => r.json()) as { listings: unknown[]; activeListings: number };
    expect(search.activeListings).toBeGreaterThan(0);
    expect(Array.isArray(search.listings)).toBe(true);

    const spots = await fetch(`${baseUrl}/api/spots`).then(r => r.json()) as { spots: unknown[] };
    expect(spots.spots.length).toBeGreaterThan(5);
  });
});
