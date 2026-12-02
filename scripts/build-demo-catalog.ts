import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Catalog, Shop } from '../src/core/models.js';
import { attachReturnShops, parseToyotaMainHtml, parseToyotaShoplistHtml } from '../src/core/toyota-parser.js';
import { loadPhotoCatalog } from '../src/server/photos.js';

const DEMO_SHOPLISTS: Record<string, { company: string; html: string }> = {
  'https://cp.toyota.jp/rentacar/shoplist/demo-tokyo.html': {
    company: 'デモレンタリース東京',
    html: `<!DOCTYPE html><html lang="ja"><body><ul>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ東京中央駅前店</p></div>
        <div class="shop__area"><p class="val">千代田区</p></div>
        <div class="shop__address"><p class="val">東京都千代田区デモ1-1-1</p></div>
        <div class="shop__tel-pc"><p class="val">03-0000-0001</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ新宿西口店</p></div>
        <div class="shop__area"><p class="val">新宿区</p></div>
        <div class="shop__address"><p class="val">東京都新宿区デモ2-2-2</p></div>
        <div class="shop__tel-pc"><p class="val">03-0000-0003</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ品川駅前店</p></div>
        <div class="shop__area"><p class="val">港区</p></div>
        <div class="shop__address"><p class="val">東京都港区デモ3-3-3</p></div>
        <div class="shop__tel-pc"><p class="val">03-0000-0010</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
    </ul></body></html>`,
  },
  'https://cp.toyota.jp/rentacar/shoplist/demo-aichi.html': {
    company: 'デモレンタリース愛知',
    html: `<!DOCTYPE html><html lang="ja"><body><ul>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ名古屋駅東店</p></div>
        <div class="shop__area"><p class="val">名古屋市</p></div>
        <div class="shop__address"><p class="val">愛知県名古屋市中村区デモ1-4-1</p></div>
        <div class="shop__tel-pc"><p class="val">052-000-0004</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ栄駅前店</p></div>
        <div class="shop__area"><p class="val">名古屋市</p></div>
        <div class="shop__address"><p class="val">愛知県名古屋市中区デモ2-5-2</p></div>
        <div class="shop__tel-pc"><p class="val">052-000-0014</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
    </ul></body></html>`,
  },
  'https://cp.toyota.jp/rentacar/shoplist/demo-osaka.html': {
    company: 'デモレンタリース大阪',
    html: `<!DOCTYPE html><html lang="ja"><body><ul>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ大阪みなみ店</p></div>
        <div class="shop__area"><p class="val">大阪市</p></div>
        <div class="shop__address"><p class="val">大阪府大阪市中央区デモ1-6-1</p></div>
        <div class="shop__tel-pc"><p class="val">06-0000-0002</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
      <li class="shop">
        <div class="shop__name"><p class="val">デモ梅田駅前店</p></div>
        <div class="shop__area"><p class="val">大阪市</p></div>
        <div class="shop__address"><p class="val">大阪府大阪市北区デモ2-7-2</p></div>
        <div class="shop__tel-pc"><p class="val">06-0000-0012</p></div>
        <div class="shop__time"><div class="vals"><p class="val"><span>01/01-12/31</span><span>08:00-20:00</span></p></div></div>
        <div class="shop__note"><p class="val">デモ用の架空店舗です</p></div>
      </li>
    </ul></body></html>`,
  },
};

export function buildDemoCatalog(rootDir = process.cwd(), fetchedAt = '2026-12-02T15:00:00.000Z'): Catalog {
  const fixturePath = resolve(rootDir, 'tests/fixtures/toyota-main-sample.html');
  const html = readFileSync(fixturePath, 'utf-8');
  const parsed = parseToyotaMainHtml(html, fetchedAt);

  const shoplistByUrl = new Map<string, Shop[]>();
  const allShops: Shop[] = [];
  for (const link of parsed.shoplistLinks) {
    const def = DEMO_SHOPLISTS[link.url];
    if (!def) continue;
    const shops = parseToyotaShoplistHtml(def.html, def.company, link.url);
    shoplistByUrl.set(link.url, shops);
    allShops.push(...shops);
  }

  const listings = attachReturnShops(parsed.listings, shoplistByUrl, allShops);
  const photos = loadPhotoCatalog(resolve(rootDir, 'data'));

  return {
    fetchedAt,
    listings,
    warnings: parsed.warnings,
    pricing: parsed.pricing,
    state: 'ready',
    error: null,
    photos,
    now: fetchedAt,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rootDir = process.cwd();
  const catalog = buildDemoCatalog(rootDir);
  const outPath = resolve(rootDir, 'public/demo-catalog.json');
  writeFileSync(outPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf-8');
  const openCount = catalog.listings.filter(l => !l.closed).length;
  console.log(`Generated ${outPath}: ${catalog.listings.length} listings (${openCount} open), ${Object.keys(catalog.photos).length} photo keys`);
}
