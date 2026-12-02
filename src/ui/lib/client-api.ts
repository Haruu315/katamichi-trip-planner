import { searchPlaces } from '../../core/geo.js';
import type { Catalog, Place, Shop } from '../../core/models.js';
import { day, dayStart, isoDay, plusDays } from '../../core/time.js';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

export function resolveAssetUrl(path: string, baseUrl: string = import.meta.env.BASE_URL): string {
  if (!path || /^https?:\/\//.test(path) || path.startsWith('data:')) return path;
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  if (path.startsWith(cleanBase)) return path;
  return `${cleanBase}${path.replace(/^\/+/, '')}`;
}

export function extractCatalogShops(catalog: Catalog): Shop[] {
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
  return shops;
}

export function searchCatalogPlaces(catalog: Catalog, query: string, limit = 12): Place[] {
  return searchPlaces(query.slice(0, 60), extractCatalogShops(catalog), limit);
}

/**
 * Keep static demo listings active regardless of when a visitor opens GitHub Pages.
 * If the earliest open listing is already in the past, shift all dates forward by the same offset
 * so relative durations and multi-leg chaining windows remain identical.
 */
export function rebaseDemoCatalogDates(catalog: Catalog, today = isoDay()): Catalog {
  const openStarts = catalog.listings.filter(l => !l.closed).map(l => l.start).sort();
  const earliest = openStarts[0];
  if (!earliest) return catalog;

  const targetStart = plusDays(today, 1);
  if (earliest >= targetStart) {
    return { ...catalog, now: new Date().toISOString() };
  }

  const offsetDays = Math.round((dayStart(targetStart) - dayStart(earliest)) / day);
  if (offsetDays <= 0) return { ...catalog, now: new Date().toISOString() };

  const nowIso = new Date().toISOString();
  return {
    ...catalog,
    fetchedAt: nowIso,
    now: nowIso,
    listings: catalog.listings.map(l => ({
      ...l,
      start: plusDays(l.start, offsetDays),
      end: plusDays(l.end, offsetDays),
      returnBy: l.returnBy ? plusDays(l.returnBy, offsetDays) : null,
    })),
  };
}

let cachedDemoCatalog: Catalog | null = null;
let inflightDemoCatalog: Promise<Catalog> | null = null;

async function loadDemoCatalog(): Promise<Catalog> {
  if (cachedDemoCatalog) return cachedDemoCatalog;
  if (!inflightDemoCatalog) {
    inflightDemoCatalog = fetch(resolveAssetUrl('/demo-catalog.json'))
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = (await res.json()) as Catalog;
        cachedDemoCatalog = rebaseDemoCatalogDates(raw);
        return cachedDemoCatalog;
      })
      .finally(() => {
        inflightDemoCatalog = null;
      });
  }
  return inflightDemoCatalog;
}

export async function fetchCatalogData(force = false): Promise<Catalog> {
  if (IS_STATIC_DEMO) {
    if (force) cachedDemoCatalog = null;
    return loadDemoCatalog();
  }
  const res = await fetch(force ? '/api/refresh' : '/api/catalog', {
    method: force ? 'POST' : 'GET',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Catalog;
}

export async function fetchPlaceSuggestions(query: string, signal?: AbortSignal): Promise<Place[]> {
  if (IS_STATIC_DEMO) {
    const catalog = await loadDemoCatalog();
    return searchCatalogPlaces(catalog, query, 12);
  }
  const res = await fetch(`/api/places?q=${encodeURIComponent(query)}`, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as { places: Place[] };
  return data.places;
}
