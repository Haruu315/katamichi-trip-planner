import { describe, expect, it } from 'vitest';
import { defaults, type Listing, type Point, type Shop } from '../src/core/models.js';
import { DEFAULT_PRICING } from '../src/core/pricing.js';
import { searchTrips } from '../src/core/router.js';

function makeShop(id: string, name: string, prefecture: string, city: string, point: Point, open = 480, close = 1200): Shop {
  return {
    id,
    company: 'テストレンタリース',
    name,
    prefecture,
    city,
    address: `${prefecture}${city}`,
    phone: '03-0000-0000',
    point,
    approximate: point,
    hours: [{ from: '01-01', through: '12-31', open, close }],
    notes: null,
    source: null,
  };
}

function makeListing(opts: {
  id: string;
  vehicle?: string;
  series?: string;
  label?: string;
  pickup: Shop;
  returns: Shop[];
  start?: string;
  end?: string;
  seats?: number | null;
  licenseYears?: number | null;
  closed?: boolean;
}): Listing {
  return {
    id: opts.id,
    provider: 'toyota',
    number: `品川300わ${opts.id}`,
    rawName: opts.label ?? 'クラウンクロスオーバーHV',
    vehicle: opts.vehicle ?? 'crown-crossover',
    series: opts.series ?? 'crown',
    label: opts.label ?? 'クラウン クロスオーバー',
    body: 'セダン',
    luxury: true,
    pickup: opts.pickup,
    returnLabel: opts.returns[0]?.name ?? '',
    returnCompany: 'テストレンタリース',
    returnSource: null,
    returns: opts.returns,
    start: opts.start ?? '2026-12-01',
    end: opts.end ?? '2026-12-05',
    returnBy: null,
    seats: opts.seats === undefined ? 5 : opts.seats,
    transmission: 'AT',
    winter: true,
    drivetrain: '4WD',
    power: 'HEV',
    etc: true,
    efficiency: 18,
    licenseYears: opts.licenseYears ?? null,
    equipment: ['禁煙', 'ETC'],
    conditions: '禁煙 AT',
    phone: '03-0000-0000',
    reservationOffice: opts.pickup.name,
    closed: opts.closed ?? false,
    source: 'https://cp.toyota.jp/rentacar/',
    firstSeen: '2026-12-01T00:00:00Z',
    lastSeen: '2026-12-01T00:00:00Z',
  };
}

const TOKYO = makeShop('s-tokyo', '東京駅店', '東京都', '千代田区', [35.6812, 139.7671]);
const SHIZUOKA = makeShop('s-shizuoka', '静岡駅店', '静岡県', '静岡市', [34.9717, 138.3891]);
const NAGOYA = makeShop('s-nagoya', '名古屋駅店', '愛知県', '名古屋市', [35.1709, 136.8815]);
const KYOTO = makeShop('s-kyoto', '京都駅店', '京都府', '京都市', [34.9858, 135.7588]);
const OSAKA = makeShop('s-osaka', '大阪駅店', '大阪府', '大阪市', [34.7025, 135.4959]);
// Far shop in the SAME prefecture (Kyoto Maizuru vs Kyoto Station ~80km apart) to test same-prefecture non-transferability!
const MAIZURU = makeShop('s-maizuru', '舞鶴店', '京都府', '舞鶴市', [35.4748, 135.3859]);

describe('Time-Constrained Multi-Leg Route Search', () => {
  it('finds one-way, round-trip, and 3+ leg multi-city tours without duplicating listings', () => {
    const listings = [
      makeListing({ id: 'L1', pickup: TOKYO, returns: [KYOTO], label: 'クラウン クロスオーバー' }),
      makeListing({ id: 'L2', pickup: KYOTO, returns: [OSAKA], vehicle: 'alphard', series: 'alphard', label: 'アルファード' }),
      makeListing({ id: 'L3', pickup: OSAKA, returns: [NAGOYA], vehicle: 'yaris', series: 'yaris-family', label: 'ヤリス' }),
      makeListing({ id: 'L4', pickup: NAGOYA, returns: [TOKYO], vehicle: 'prius', series: 'prius-family', label: 'プリウス' }),
    ];

    // 1. One-way / discover
    const discover = searchTrips(listings, { ...defaults, mode: 'discover', origin: '東京駅', days: 4 }, DEFAULT_PRICING, '2026-12-01');
    expect(discover.plans.length).toBeGreaterThan(0);
    // Regression guard: rental leg duration must be passed in minutes (not ms), keeping 1-leg total realistic
    const firstSingle = discover.plans.find(p => p.rentalCount === 1);
    expect(firstSingle).toBeDefined();
    expect(firstSingle!.total!).toBeGreaterThan(2200);
    expect(firstSingle!.total!).toBeLessThan(35000);

    // 2. Round-trip / Multi-leg tour A->B->C->D->A (4 rental cars chained!)
    const tour = searchTrips(
      listings,
      { ...defaults, mode: 'tour', origin: '東京駅', home: true, publicTransit: false, days: 5, cars: 5 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    const fullLoop = tour.plans.find(p => p.rentalCount === 4 && p.returned);
    expect(fullLoop).toBeDefined();
    // Verify no duplicate listing reused
    const usedIds = fullLoop!.legs.filter(l => l.listing).map(l => l.listing!.id);
    expect(new Set(usedIds).size).toBe(usedIds.length);
  });

  it('rejects transfers between distant shops even within the same prefecture', () => {
    const listings = [
      makeListing({ id: 'L1', pickup: TOKYO, returns: [KYOTO] }),
      // Next car is in Maizuru (Kyoto Prefecture, ~80km away) -> must NOT chain!
      makeListing({ id: 'L2', pickup: MAIZURU, returns: [TOKYO] }),
    ];
    const res = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', home: true, publicTransit: false, days: 4 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(res.plans).toHaveLength(0);
    expect(res.suggestions.length).toBeGreaterThan(0);
  });

  it('rejects schedule conflicts, capacity violations, license violations, and budget excess', () => {
    const listings = [
      // Expired before search start
      makeListing({ id: 'EXPIRED', pickup: TOKYO, returns: [SHIZUOKA], start: '2026-11-20', end: '2026-11-28' }),
      // Too few seats for 6 people
      makeListing({ id: 'SMALL', pickup: TOKYO, returns: [SHIZUOKA], seats: 4 }),
      // Requires 3 years license
      makeListing({ id: 'LIC', pickup: TOKYO, returns: [SHIZUOKA], seats: 7, licenseYears: 3 }),
    ];

    const res = searchTrips(
      listings,
      { ...defaults, mode: 'discover', origin: '東京駅', people: 6, licenseYears: 1, days: 2 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(res.plans).toHaveLength(0);
  });

  it('falls back to public transit return when no return rental exists and publicTransit is enabled', () => {
    const listings = [makeListing({ id: 'L1', pickup: TOKYO, returns: [KYOTO] })];

    const noTransit = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', home: true, publicTransit: false, days: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(noTransit.plans).toHaveLength(0);

    const withTransit = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', home: true, publicTransit: true, days: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(withTransit.plans.length).toBeGreaterThan(0);
    expect(withTransit.plans[0]!.returned).toBe(true);
    expect(withTransit.plans[0]!.legs.some(l => l.mode === 'transit')).toBe(true);
  });

  it('flags unknown seats / unknown hours as explicit checks instead of hiding uncertainty', () => {
    const unknownShop: Shop = { ...SHIZUOKA, hours: [] };
    const listings = [makeListing({ id: 'UNK', pickup: { ...TOKYO, hours: [] }, returns: [unknownShop], seats: null })];
    const res = searchTrips(
      listings,
      { ...defaults, mode: 'discover', origin: '東京駅', days: 2 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(res.plans.length).toBeGreaterThan(0);
    expect(res.plans[0]!.checks.some(c => c.includes('乗車定員'))).toBe(true);
    expect(res.plans[0]!.checks.some(c => c.includes('営業時間'))).toBe(true);
  });

  it('respects strict budget and return deadline constraints', () => {
    const listings = [
      makeListing({ id: 'L1', pickup: TOKYO, returns: [KYOTO] }),
      makeListing({ id: 'L2', pickup: KYOTO, returns: [TOKYO] }),
    ];
    const tightBudget = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', people: 1, budget: 1500, days: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(tightBudget.plans).toHaveLength(0);

    const shortDeadline = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', days: 1, maxDrive: 3, home: true, publicTransit: false },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(shortDeadline.plans).toHaveLength(0);
  });

  it('finds feeder rental -> desired vehicle chains AND transit-approach -> desired vehicle return trips, and reports closed matches transparently', () => {
    const listings = [
      // Feeder rental Tokyo -> Nagoya (Yaris)
      makeListing({ id: 'FEEDER', pickup: TOKYO, returns: [NAGOYA], vehicle: 'yaris', series: 'yaris-family', label: 'ヤリス' }),
      // Desired vehicle starts in Nagoya and returns to Tokyo (Crown Crossover)
      makeListing({ id: 'CROWN_NGY', pickup: NAGOYA, returns: [TOKYO], vehicle: 'crown-crossover', series: 'crown', label: 'クラウン クロスオーバー' }),
      // Distant desired vehicle in Kyoto -> Tokyo (Alphard)
      makeListing({ id: 'ALPHARD_KYO', pickup: KYOTO, returns: [TOKYO], vehicle: 'alphard', series: 'alphard', label: 'アルファード' }),
      // Closed Crown in Tokyo
      makeListing({ id: 'CROWN_CLOSED', pickup: TOKYO, returns: [KYOTO], vehicle: 'crown-crossover', series: 'crown', label: 'クラウン クロスオーバー', closed: true }),
    ];

    // 1. Bare 'crown' matches crown-crossover AND discovers feeder (Yaris Tokyo->Nagoya) + Crown (Nagoya->Tokyo) round trip!
    const crownRes = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', vehicle: 'crown', home: true, publicTransit: false, days: 3, cars: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(crownRes.plans.length).toBeGreaterThan(0);
    expect(crownRes.plans[0]!.legs.some(l => l.listing?.id === 'FEEDER')).toBe(true);
    expect(crownRes.plans[0]!.legs.some(l => l.listing?.id === 'CROWN_NGY')).toBe(true);
    expect(crownRes.plans[0]!.returned).toBe(true);
    expect(crownRes.closedMatches.some(l => l.id === 'CROWN_CLOSED')).toBe(true);

    // 2. Transit-approach to distant Alphard (Tokyo -> transit -> Kyoto -> Alphard -> Tokyo)!
    const alphardRes = searchTrips(
      listings,
      { ...defaults, mode: 'return', origin: '東京駅', vehicle: 'alphard', home: true, publicTransit: true, days: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(alphardRes.plans.length).toBeGreaterThan(0);
    expect(alphardRes.plans[0]!.legs[0]!.mode).toBe('transit');
    expect(alphardRes.plans[0]!.legs[1]!.listing?.id).toBe('ALPHARD_KYO');
    expect(alphardRes.plans[0]!.returned).toBe(true);
    expect(alphardRes.plans[0]!.access).toBe(0);
  });

  it('does not confuse 東京都 with 京都 when filtering by destination or avoid', () => {
    const listings = [
      makeListing({ id: 'TO_NAGOYA', pickup: TOKYO, returns: [NAGOYA] }),
      makeListing({ id: 'BACK_TOKYO', pickup: NAGOYA, returns: [TOKYO] }),
    ];
    // Searching destination='京都' must NOT match a plan ending in 東京都!
    const destKyoto = searchTrips(
      listings,
      { ...defaults, mode: 'destination', origin: '東京駅', destination: '京都', days: 3 },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(destKyoto.plans).toHaveLength(0);

    // Avoiding '京都' must NOT exclude listings in 東京都!
    const avoidKyoto = searchTrips(
      listings,
      { ...defaults, mode: 'cars', avoid: '京都' },
      DEFAULT_PRICING,
      '2026-12-01',
    );
    expect(avoidKyoto.listings.length).toBe(2);
  });
});
