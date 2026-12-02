import { describe, expect, it } from 'vitest';
import { defaults, type Listing, type Point, type Shop } from '../src/core/models.js';
import { DEFAULT_PRICING } from '../src/core/pricing.js';
import { findLocalDaytripDeals, searchTrips } from '../src/core/router.js';

function shop(id: string, name: string, prefecture: string, city: string, point: Point): Shop {
  return {
    id,
    company: 'テストレンタリース',
    name,
    prefecture,
    city,
    address: `${prefecture}${city}`,
    phone: '042-000-0000',
    point,
    approximate: point,
    hours: [{ from: '01-01', through: '12-31', open: 480, close: 1200 }],
    notes: null,
    source: null,
  };
}

function listing(id: string, pickup: Shop, returns: Shop[]): Listing {
  return {
    id,
    provider: 'toyota',
    number: `多摩500わ${id}`,
    rawName: 'ルーミー',
    vehicle: 'roomy',
    series: 'roomy',
    label: 'ルーミー',
    body: 'コンパクトカー',
    luxury: false,
    pickup,
    returnLabel: returns[0]?.name ?? '',
    returnCompany: 'テストレンタリース',
    returnSource: null,
    returns,
    start: '2026-12-01',
    end: '2026-12-05',
    returnBy: null,
    seats: 5,
    transmission: 'AT',
    winter: false,
    drivetrain: '2WD',
    power: 'gasoline',
    etc: true,
    efficiency: 16,
    licenseYears: null,
    equipment: ['禁煙', 'ETC'],
    conditions: '禁煙 5人乗り AT',
    phone: '042-000-0000',
    reservationOffice: pickup.name,
    closed: false,
    source: 'https://cp.toyota.jp/rentacar/',
    firstSeen: '2026-12-01T00:00:00Z',
    lastSeen: '2026-12-01T00:00:00Z',
  };
}

const HIGASHIMURAYAMA = shop('s-hm', '東村山店', '東京都', '東村山市', [35.7547, 139.4686]);
const HACHIOJI = shop('s-ho', '八王子駅前店', '東京都', '八王子市', [35.6556, 139.3389]);
const CHOFU = shop('s-cf', '調布店', '東京都', '調布市', [35.6506, 139.5407]);
const NARITA = shop('s-nr', '成田空港店', '千葉県', '成田市', [35.7720, 140.3929]);
const KAWASAKI = shop('s-kw', '川崎駅前店', '神奈川県', '川崎市', [35.5314, 139.6969]);
const YOKOHAMA = shop('s-yh', '横浜駅西口店', '神奈川県', '横浜市', [35.4658, 139.6223]);
const SAGAMIHARA = shop('s-sg', '相模原店', '神奈川県', '相模原市', [35.5714, 139.3731]);
const UENO = shop('s-un', '上野駅前店', '東京都', '台東区', [35.7120, 139.7760]);
const GOTEMBA = shop('s-gt', '御殿場駅前店', '静岡県', '御殿場市', [35.3087, 138.9347]);
const AOMORI = shop('s-ao', '青森駅前店', '青森県', '青森市', [40.8244, 140.7400]);

describe('Local Daytrip / Car-Share Replacement Mode', () => {
  it('discovers all Tokyo/Kanto near-area pickup & return pairs by default (100km) and preserves all return cities like 相模原市', () => {
    const listings = [
      listing('LOCAL1', HIGASHIMURAYAMA, [YOKOHAMA, KAWASAKI, SAGAMIHARA]),
      listing('LOCAL2', HACHIOJI, [GOTEMBA]),
      listing('LOCAL3', CHOFU, [GOTEMBA]),
      listing('LOCAL4', NARITA, [GOTEMBA]),
      listing('FAR1', HIGASHIMURAYAMA, [AOMORI]),
    ];

    const res = searchTrips(
      listings,
      { ...defaults, mode: 'local-daytrip', origin: '東京駅', days: 1, people: 4, freeDriveKm: 300 },
      DEFAULT_PRICING,
      '2026-12-01',
    );

    expect(res.localDeals.map(d => d.listing.id)).toEqual(['LOCAL1', 'LOCAL3', 'LOCAL2', 'LOCAL4']);
    const top = res.localDeals[0]!;
    expect(top.returnShop.name).toBe('川崎駅前店');
    // Regression guard: 相模原市 must NOT disappear when 東京駅 is selected!
    expect(top.returnCities).toContain('相模原市');
    expect(top.closestReturnToPickup.name).toBe('相模原店');
    expect(top.proximityTier).toBe('very-close');
    expect(top.comparison.savingsVsCarShare).toBeGreaterThan(3000);
  });

  it('supports independent pickup area (e.g. 西東京) and preferred return area (e.g. 上野駅)', () => {
    const listings = [
      listing('TO_KANAGAWA', HIGASHIMURAYAMA, [YOKOHAMA, KAWASAKI, SAGAMIHARA]),
      listing('TO_UENO', HIGASHIMURAYAMA, [UENO]),
    ];

    const res = searchTrips(
      listings,
      { ...defaults, mode: 'local-daytrip', origin: '西東京', returnTo: '上野駅', days: 1, people: 2, freeDriveKm: 200 },
      DEFAULT_PRICING,
      '2026-12-01',
    );

    expect(res.localDeals).toHaveLength(2);
    // Return to Ueno (~0.3km from Ueno Station) must rank ABOVE Kawasaki (~21km from Ueno Station)
    expect(res.localDeals[0]!.listing.id).toBe('TO_UENO');
    expect(res.localDeals[0]!.pickupFromOriginKm!).toBeLessThan(10); // close to 西東京
    expect(res.localDeals[0]!.returnToOriginKm!).toBeLessThan(5); // close to 上野駅
    // For Kanagawa listing, Kawasaki is picked as closest to Ueno while Sagamihara stays visible
    expect(res.localDeals[1]!.returnShop.name).toBe('川崎駅前店');
    expect(res.localDeals[1]!.closestReturnToPickup.name).toBe('相模原店');
    expect(res.localDeals[1]!.returnCities).toContain('相模原市');
  });

  it('shows larger savings vs car-share as free-drive distance grows (distance fee = 0 yen)', () => {
    const listings = [listing('LOCAL1', HIGASHIMURAYAMA, [KAWASAKI])];
    const shortDeals = findLocalDaytripDeals(
      listings,
      { ...defaults, mode: 'local-daytrip', days: 1, freeDriveKm: 80, localReturnMaxKm: 50 },
      null,
      null,
      DEFAULT_PRICING,
      '2026-12-01',
    );
    const longDeals = findLocalDaytripDeals(
      listings,
      { ...defaults, mode: 'local-daytrip', days: 1, freeDriveKm: 350, localReturnMaxKm: 50 },
      null,
      null,
      DEFAULT_PRICING,
      '2026-12-01',
    );

    expect(shortDeals).toHaveLength(1);
    expect(longDeals).toHaveLength(1);
    expect(longDeals[0]!.comparison.savingsVsCarShare).toBeGreaterThan(shortDeals[0]!.comparison.savingsVsCarShare);
  });
});
