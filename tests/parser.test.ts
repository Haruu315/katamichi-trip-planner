import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseToyotaMainHtml, parseToyotaShoplistHtml } from '../src/core/toyota-parser.js';
import { haversineKm, inferApproximatePoint } from '../src/core/geo.js';
import { active, dateRange } from '../src/core/time.js';
import { CatalogStore } from '../src/server/db.js';
import { CatalogService } from '../src/server/toyota-fetcher.js';

describe('Toyota HTML Parser & Catalog Resilience', () => {
  it('parses the synthetic Katamichi GO! fixture without warnings and deduplicates start/return tabs', () => {
    const html = readFileSync(resolve(process.cwd(), 'tests/fixtures/toyota-main-sample.html'), 'utf-8');
    const parsed = parseToyotaMainHtml(html, '2026-12-01T08:00:00.000Z');
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.listings).toHaveLength(5);
    expect(parsed.shoplistLinks).toHaveLength(3);
    expect(parsed.pricing.maxHours).toBe(48);
    expect(parsed.pricing.tiers).toEqual([
      { hours: 24, yen: 2200 },
      { hours: 48, yen: 4400 },
    ]);
    expect(parsed.pricing.waiverDaily).toBe(1100);
    expect(parsed.pricing.oneWayIncluded).toBe(true);
    // Distinguishes open vs show-entry-end (closed)
    expect(parsed.listings.some(l => l.closed)).toBe(true);
    expect(parsed.listings.some(l => !l.closed)).toBe(true);
    // Deduplicated IDs
    const ids = new Set(parsed.listings.map(l => l.id));
    expect(ids.size).toBe(parsed.listings.length);
  });

  it('detects HTML structure changes and reports warnings', () => {
    const broken = parseToyotaMainHtml('<html><body><div>changed layout</div></body></html>', '2026-12-01T08:00:00Z');
    expect(broken.listings).toHaveLength(0);
    expect(broken.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('handles month-rollover and year-rollover date ranges accurately', () => {
    expect(dateRange('2026年11月27日 ～ 12月4日')).toEqual(['2026-11-27', '2026-12-04']);
    expect(dateRange('2026年12月29日 ～ 1月3日')).toEqual(['2026-12-29', '2027-01-03']);
    expect(dateRange('2026年2月30日 ～ 3月1日')).toBeNull();
  });

  it('handles missing fields without fabricating values and deduplicates identical vehicles', () => {
    const sampleHtml = `
      <div class="block_area_fee">最大48時間 ワンウェイ料金は、基本料金に含まれます 免責補償料1,100円</div>
      <ul id="service-items-shop-type-start">
        <li class="service-item">
          <div class="service-item__body">
            <div class="service-item__shop-start"><p>デモレンタリース東京 デモ中央駅前店 <small>（東京都 港区）</small></p></div>
            <div class="service-item__shop-return"><p>デモレンタリース京都 返却可能店舗 <small>（下記参照）</small></p></div>
            <div class="service-item__date"><p>2026年12月29日 ～ 1月2日</p></div>
            <div class="service-item__info__car-type"><p>クラウンクロスオーバーHV デモ300わ1234</p></div>
            <div class="service-item__info__condition"><p>禁煙 AT</p></div>
            <div class="service-item__reserve-shop">デモ中央駅前店</div>
            <div class="service-item__reserve-tel">03-0000-0010</div>
          </div>
        </li>
        <li class="service-item">
          <div class="service-item__body">
            <div class="service-item__shop-start"><p>デモレンタリース東京 デモ中央駅前店 <small>（東京都 港区）</small></p></div>
            <div class="service-item__shop-return"><p>デモレンタリース京都 返却可能店舗 <small>（下記参照）</small></p></div>
            <div class="service-item__date"><p>2026年12月29日 ～ 1月2日</p></div>
            <div class="service-item__info__car-type"><p>クラウンクロスオーバーHV デモ300わ1234</p></div>
            <div class="service-item__info__condition"><p>禁煙 AT</p></div>
            <div class="service-item__reserve-shop">デモ中央駅前店</div>
            <div class="service-item__reserve-tel">03-0000-0010</div>
          </div>
        </li>
      </ul>
    `;
    const parsed = parseToyotaMainHtml(sampleHtml, '2026-12-01T00:00:00Z');
    expect(parsed.listings).toHaveLength(1);
    const car = parsed.listings[0]!;
    expect(car.start).toBe('2026-12-29');
    expect(car.end).toBe('2027-01-02');
    expect(car.seats).toBeNull(); // Never fabricated!
    expect(car.winter).toBeNull();
    expect(car.number).toBe('デモ300わ1234');
    expect(active(car, '2027-01-02')).toBe(true);
    expect(active(car, '2027-01-03')).toBe(false);
  });

  it('parses return shoplist HTML including seasonal hours and notes', () => {
    const html = `
      <ul>
        <li class="shop">
          <div class="shop__area"><p class="val">東京駅</p></div>
          <div class="shop__name"><p class="val">デモ中央駅前店</p></div>
          <div class="shop__address"><p class="val">東京都港区デモ1-2-3</p></div>
          <div class="shop__tel-pc"><p class="val">03-0000-0010</p></div>
          <div class="shop__time"><div class="vals">
            <p class="val"><span>07/01-12/27</span><span>07:00-20:00</span></p>
            <p class="val"><span>12/28-01/03</span><span>08:00-19:00</span></p>
          </div></div>
          <div class="shop__note"><p class="val">※空港への返却はできません</p></div>
        </li>
      </ul>
    `;
    const shops = parseToyotaShoplistHtml(html, 'デモレンタリース東京株式会社', 'https://example.invalid/shoplist/demo.html');
    expect(shops).toHaveLength(1);
    expect(shops[0]!.name).toBe('デモ中央駅前店');
    expect(shops[0]!.hours).toHaveLength(2);
    expect(shops[0]!.hours[0]).toEqual({ from: '07-01', through: '12-27', open: 420, close: 1200 });
    expect(shops[0]!.notes).toContain('空港');
  });

  it('infers prefecture-consistent coordinates without substring collisions (e.g. 東京都文京区 vs 京都, 春日井市柏井町 vs 柏市)', () => {
    const bunkyo = inferApproximatePoint({ name: '本郷三丁目駅前店', prefecture: '東京都', city: '文京区', address: '文京区本郷3-36-8' });
    const kasugai = inferApproximatePoint({ name: '勝川駅前店', prefecture: '愛知県', city: '春日井市', address: '春日井市柏井町1-59' });
    expect(bunkyo).not.toBeNull();
    expect(kasugai).not.toBeNull();
    // Bunkyo must be near Tokyo Station (<10km), NOT Kyoto (~370km)
    expect(haversineKm(bunkyo!, [35.6812, 139.7671])).toBeLessThan(10);
    // Kasugai must be near Nagoya (<25km), NOT Kashiwa/Chiba (~280km)
    expect(haversineKm(kasugai!, [35.1709, 136.8815])).toBeLessThan(25);
  });

  it('falls back to last valid cached snapshot with stale state when live fetch fails', async () => {
    const store = new CatalogStore(':memory:');
    const html = readFileSync(resolve(process.cwd(), 'tests/fixtures/toyota-main-sample.html'), 'utf-8');
    const parsed = parseToyotaMainHtml(html, '2026-11-30T00:00:00.000Z');
    store.saveSnapshot({
      fetchedAt: '2026-11-30T00:00:00.000Z',
      listings: parsed.listings,
      warnings: [],
      pricing: parsed.pricing,
    });

    const failingFetch: typeof fetch = async () => {
      throw new Error('Network unreachable');
    };
    const svc = new CatalogService(store, { enabled: true, refreshHours: 6, retries: 0, fetchImpl: failingFetch });
    const catalog = await svc.getCatalog(true);
    expect(catalog.state).toBe('stale');
    expect(catalog.error).toContain('Network unreachable');
    expect(catalog.listings.length).toBe(parsed.listings.length);
    store.close();
  });
});
