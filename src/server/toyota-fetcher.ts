import type { Catalog, Shop, Snapshot } from '../core/models.js';
import { OFFICIAL } from '../core/models.js';
import { attachReturnShops, parseToyotaMainHtml, parseToyotaShoplistHtml } from '../core/toyota-parser.js';
import type { CatalogStore } from './db.js';
import { loadPhotoCatalog } from './photos.js';

const USER_AGENT = 'MichinoriTripResearch/1.0 (+non-commercial local lookup; polite rate-limited fetch)';

export type FetcherOptions = {
  enabled: boolean;
  refreshHours: number;
  timeoutMs?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
};

async function fetchTextWithRetry(
  url: string,
  timeoutMs: number,
  retries: number,
  fetchImpl: typeof fetch,
): Promise<string> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }
      return await res.text();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function fetchToyotaLiveSnapshot(options: {
  timeoutMs?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
  onMainHtml?: (html: string) => void;
} = {}): Promise<Snapshot> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const retries = options.retries ?? 2;
  const fetchImpl = options.fetchImpl ?? fetch;
  const fetchedAt = new Date().toISOString();

  const mainHtml = await fetchTextWithRetry(OFFICIAL, timeoutMs, retries, fetchImpl);
  options.onMainHtml?.(mainHtml);

  const parsed = parseToyotaMainHtml(mainHtml, fetchedAt);
  const shoplistByUrl = new Map<string, Shop[]>();
  const allShops: Shop[] = [];
  const warnings = [...parsed.warnings];

  // Fetch shoplist pages politely (concurrency 4, small delay between batches)
  const links = parsed.shoplistLinks;
  const batchSize = 4;
  for (let i = 0; i < links.length; i += batchSize) {
    const batch = links.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async link => {
        const html = await fetchTextWithRetry(link.url, timeoutMs, 1, fetchImpl);
        return { link, shops: parseToyotaShoplistHtml(html, link.company, link.url) };
      }),
    );
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        shoplistByUrl.set(r.value.link.url, r.value.shops);
        allShops.push(...r.value.shops);
      } else {
        warnings.push(`一部返却可能店舗一覧の取得に失敗しました: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
      }
    }
    if (i + batchSize < links.length) {
      await new Promise(r => setTimeout(r, 120));
    }
  }

  const listings = attachReturnShops(parsed.listings, shoplistByUrl, allShops);
  return {
    fetchedAt,
    listings,
    warnings,
    pricing: parsed.pricing,
  };
}

export class CatalogService {
  private inflight: Promise<Catalog> | null = null;
  private lastError: string | null = null;

  constructor(
    private store: CatalogStore,
    private options: FetcherOptions,
    private dataDir?: string,
  ) {}

  private isFresh(snapshot: Snapshot): boolean {
    const ageMs = Date.now() - Date.parse(snapshot.fetchedAt);
    return Number.isFinite(ageMs) && ageMs < this.options.refreshHours * 60 * 60 * 1000;
  }

  async getCatalog(forceRefresh = false): Promise<Catalog> {
    const cached = this.store.latestSnapshot();
    const photos = loadPhotoCatalog(this.dataDir);
    const now = new Date().toISOString();

    if (!forceRefresh && cached && (this.isFresh(cached) || !this.options.enabled)) {
      return {
        ...cached,
        state: this.isFresh(cached) ? 'ready' : 'stale',
        error: this.lastError,
        photos,
        now,
      };
    }

    if (!this.options.enabled) {
      if (cached) {
        return { ...cached, state: 'stale', error: '自動取得は無効に設定されています。', photos, now };
      }
      return {
        fetchedAt: now,
        listings: [],
        warnings: ['データ取得が無効化されており、保存済みスナップショットもありません。'],
        pricing: null,
        state: 'unavailable',
        error: 'TOYOTA_ENABLED=false のためデータ未取得です。',
        photos,
        now,
      };
    }

    if (!this.inflight) {
      this.inflight = this.refreshInternal().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  private async refreshInternal(): Promise<Catalog> {
    const photos = loadPhotoCatalog(this.dataDir);
    const now = new Date().toISOString();
    try {
      const live = await fetchToyotaLiveSnapshot({
        timeoutMs: this.options.timeoutMs,
        retries: this.options.retries,
        fetchImpl: this.options.fetchImpl,
      });
      const saved = this.store.saveSnapshot(live);
      this.lastError = null;
      return {
        ...saved,
        state: 'ready',
        error: null,
        photos,
        now,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.store.logFetch(now, 'error', 0, 0, msg);
      const fallback = this.store.latestSnapshot();
      if (fallback) {
        return {
          ...fallback,
          state: 'stale',
          error: `最新データの取得に失敗したため、前回取得済みのデータを表示しています（${msg}）。`,
          photos,
          now,
        };
      }
      return {
        fetchedAt: now,
        listings: [],
        warnings: ['公式サイトからのデータ取得に失敗しました。'],
        pricing: null,
        state: 'unavailable',
        error: msg,
        photos,
        now,
      };
    }
  }

  logs() {
    return this.store.recentLogs(10);
  }
}
