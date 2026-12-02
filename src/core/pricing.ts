import type { CarShareComparison, Cost, Criteria, Leg, Listing, Pricing, Road, RoadPolicy } from './models.js';
import { OFFICIAL } from './models.js';
import { estimatedEfficiency } from './vehicles.js';

export const DEFAULT_PRICING: Pricing = {
  tiers: [
    { hours: 24, yen: 2200 },
    { hours: 48, yen: 4400 },
  ],
  maxHours: 48,
  waiverDaily: 1100,
  oneWayIncluded: true,
  source: OFFICIAL,
};

export function rentalBaseFee(durationMinutes: number, pricing: Pricing | null): { yen: number | null; kind: Cost['kind']; hoursTier: number } {
  const rule = pricing ?? DEFAULT_PRICING;
  const hours = Math.max(1, Math.ceil(durationMinutes / 60));
  if (hours > rule.maxHours) {
    return { yen: null, kind: 'unknown', hoursTier: hours };
  }
  const sorted = [...rule.tiers].sort((a, b) => a.hours - b.hours);
  const tier = sorted.find(t => hours <= t.hours);
  if (!tier) return { yen: null, kind: 'unknown', hoursTier: hours };
  return { yen: tier.yen, kind: 'official', hoursTier: tier.hours };
}

export function waiverFee(durationMinutes: number, enabled: boolean, pricing: Pricing | null): Cost | null {
  if (!enabled) return null;
  const rule = pricing ?? DEFAULT_PRICING;
  const days = Math.max(1, Math.ceil(durationMinutes / (24 * 60)));
  return {
    label: `免責補償（${days}日分）`,
    yen: rule.waiverDaily * days,
    kind: 'official',
  };
}

export function estimateFuelCost(
  km: number,
  listing: Listing,
  criteria: Pick<Criteria, 'fuelPrice' | 'kmPerL'>,
): Cost {
  if (listing.power === 'EV' || listing.vehicle === 'bz4x') {
    // Rough charging estimate (~8 yen/km) clearly marked as estimate
    return {
      label: '充電代（概算）',
      yen: Math.round(km * 8),
      kind: 'estimate',
    };
  }
  const kmPerL = criteria.kmPerL ?? listing.efficiency ?? estimatedEfficiency(listing.vehicle, listing.power) ?? 15.0;
  const liters = km / Math.max(4, kmPerL);
  const yen = Math.round(liters * criteria.fuelPrice);
  return {
    label: `ガソリン代（${kmPerL}km/L・${criteria.fuelPrice}円/L）`,
    yen,
    kind: criteria.kmPerL ? 'input' : 'estimate',
  };
}

export function estimateTollCost(
  km: number,
  policy: RoadPolicy,
  userToll: number | null,
): Cost {
  if (userToll !== null) {
    return { label: '高速道路料金（手入力）', yen: Math.max(0, Math.round(userToll)), kind: 'input' };
  }
  if (policy === 'local' || km < 25) {
    return { label: '高速道路料金（一般道中心）', yen: 0, kind: 'estimate' };
  }
  // Approximate NEXCO ordinary vehicle rate (~24.6 yen/km + terminal 150 yen)
  const ratio = policy === 'express' ? 0.8 : 0.42;
  const expressKm = Math.max(0, km * ratio);
  const yen = Math.round((expressKm * 24.6 + 150) / 10) * 10;
  return {
    label: policy === 'express' ? '高速道路料金（概算・高速中心）' : '高速道路料金（概算・一部高速）',
    yen,
    kind: 'estimate',
  };
}

export function computeRentalLegCosts(
  listing: Listing,
  durationMinutes: number,
  road: Road | null,
  criteria: Criteria,
  pricing: Pricing | null,
): Cost[] {
  const costs: Cost[] = [];
  const base = rentalBaseFee(durationMinutes, pricing);
  costs.push({
    label: `車両基本料金（${base.hoursTier}時間まで・ワンウェイ込）`,
    yen: base.yen,
    kind: base.kind,
  });
  const cdw = waiverFee(durationMinutes, criteria.waiver, pricing);
  if (cdw) costs.push(cdw);
  if (criteria.noc !== null && criteria.noc > 0) {
    costs.push({ label: 'NOC補償（入力）', yen: Math.round(criteria.noc), kind: 'input' });
  }
  if (criteria.etc !== null && criteria.etc > 0) {
    costs.push({ label: 'ETCカード貸出（入力）', yen: Math.round(criteria.etc), kind: 'input' });
  }
  if (criteria.options !== null && criteria.options > 0) {
    costs.push({ label: 'オプション料金（入力）', yen: Math.round(criteria.options), kind: 'input' });
  }
  if (road) {
    costs.push(estimateFuelCost(road.km, listing, criteria));
    const toll = estimateTollCost(road.km, criteria.road, null);
    if (toll.yen !== null && toll.yen > 0) costs.push(toll);
  } else {
    costs.push({ label: 'ガソリン代・高速代', yen: null, kind: 'unknown' });
  }
  return costs;
}

export function summarizePlanCosts(legs: Leg[], criteria: Criteria): {
  costs: Cost[];
  total: number | null;
  perPerson: number | null;
  known: number;
  officialTotal: number;
  estimateTotal: number;
  inputTotal: number;
  transportTotal: number;
  stayAndFoodTotal: number;
  budgetRemaining: number | null;
} {
  const costs: Cost[] = [];
  for (const leg of legs) {
    for (const c of leg.costs) {
      costs.push(c);
    }
  }
  // If user specified an explicit total highway toll override, replace estimated tolls
  if (criteria.toll !== null) {
    const filtered = costs.filter(c => !c.label.startsWith('高速道路料金'));
    costs.length = 0;
    costs.push(...filtered, { label: '高速道路料金（手入力合計）', yen: Math.round(criteria.toll), kind: 'input' });
  }
  if (criteria.accessFare !== null && criteria.accessFare > 0) {
    costs.push({ label: '出発店舗までの交通費（入力）', yen: Math.round(criteria.accessFare), kind: 'input' });
  }
  if (criteria.parking !== null && criteria.parking > 0) {
    costs.push({ label: '駐車場代（入力）', yen: Math.round(criteria.parking), kind: 'input' });
  }
  let stayAndFoodTotal = 0;
  if (criteria.hotel !== null && criteria.hotel > 0) {
    const v = Math.round(criteria.hotel);
    stayAndFoodTotal += v;
    costs.push({ label: '宿泊費（入力）', yen: v, kind: 'input' });
  }
  if (criteria.food !== null && criteria.food > 0) {
    const v = Math.round(criteria.food);
    stayAndFoodTotal += v;
    costs.push({ label: '食費（入力）', yen: v, kind: 'input' });
  }
  if (criteria.activities !== null && criteria.activities > 0) {
    const v = Math.round(criteria.activities);
    stayAndFoodTotal += v;
    costs.push({ label: '観光費・その他（入力）', yen: v, kind: 'input' });
  }

  let officialTotal = 0;
  let estimateTotal = 0;
  let inputTotal = 0;
  let hasUnknown = false;
  for (const c of costs) {
    if (c.yen === null) {
      hasUnknown = true;
      continue;
    }
    if (c.kind === 'official') officialTotal += c.yen;
    else if (c.kind === 'estimate') estimateTotal += c.yen;
    else if (c.kind === 'input') inputTotal += c.yen;
  }

  const known = officialTotal + estimateTotal + inputTotal;
  const transportTotal = known - stayAndFoodTotal;
  const total = hasUnknown && known === 0 ? null : known;
  const people = Math.max(1, Math.round(criteria.people || 1));
  const perPerson = total !== null ? Math.ceil(total / people) : null;
  const budgetRemaining =
    criteria.budget !== null && perPerson !== null ? criteria.budget - perPerson : null;

  return {
    costs,
    total,
    perPerson,
    known,
    officialTotal,
    estimateTotal,
    inputTotal,
    transportTotal,
    stayAndFoodTotal,
    budgetRemaining,
  };
}

export function compareRoadPolicies(
  totalKm: number,
  listing: Listing | null,
  criteria: Criteria,
): { policy: RoadPolicy; label: string; minutes: number; tollYen: number; fuelYen: number; deltaNote: string }[] {
  const policies: { policy: RoadPolicy; label: string; speed: number; detour: number }[] = [
    { policy: 'express', label: '高速道路中心', speed: totalKm > 60 ? 68 : 45, detour: 1.0 },
    { policy: 'mixed', label: '一部高速道路', speed: totalKm > 60 ? 52 : 38, detour: 1.03 },
    { policy: 'local', label: '一般道中心', speed: totalKm > 40 ? 38 : 26, detour: 1.06 },
  ];
  const ref = policies[0]!;
  const refMin = Math.round((totalKm / ref.speed) * 60);
  const dummyListing = listing ?? ({ vehicle: 'yaris', power: 'gasoline', efficiency: 18 } as Listing);

  return policies.map(p => {
    const km = Math.round(totalKm * p.detour);
    const minutes = Math.round((km / p.speed) * 60);
    const toll = estimateTollCost(km, p.policy, null).yen ?? 0;
    const fuel = estimateFuelCost(km, dummyListing, criteria).yen ?? 0;
    const diffMin = minutes - refMin;
    const deltaNote =
      p.policy === 'express'
        ? '最短目安'
        : `+${Math.floor(diffMin / 60)}時間${diffMin % 60}分（高速代節約）`;
    return { policy: p.policy, label: p.label, minutes, tollYen: toll, fuelYen: fuel, deltaNote };
  });
}

export function compareWithCarShare(
  driveKm: number,
  hoursTier: 24 | 48,
  listing: Listing,
  criteria: Criteria,
  pricing: Pricing | null,
  pickupKm: number | null,
  returnKm: number | null,
): CarShareComparison {
  const rule = pricing ?? DEFAULT_PRICING;
  const baseYen = rule.tiers.find(t => t.hours === hoursTier)?.yen ?? (hoursTier === 24 ? 2200 : 4400);
  const days = hoursTier === 24 ? 1 : 2;
  const katamichiCosts: Cost[] = [
    { label: `片道GO! 基本料金（${hoursTier}時間まで・ワンウェイ込）`, yen: baseYen, kind: 'official' },
  ];
  if (criteria.waiver) {
    katamichiCosts.push({ label: `免責補償（${days}日分）`, yen: rule.waiverDaily * days, kind: 'official' });
  }
  const fuel = estimateFuelCost(driveKm, listing, criteria);
  katamichiCosts.push(fuel);

  // Estimate pickup + return local train/bus fare (or user override)
  const transitDist = (pickupKm ?? 0) + (returnKm ?? 0);
  const estLocalAccess =
    criteria.accessFare !== null
      ? Math.round(criteria.accessFare)
      : transitDist > 2
        ? Math.round((Math.min(1800, Math.max(240, transitDist * 22))) / 10) * 10
        : 0;
  if (estLocalAccess > 0) {
    katamichiCosts.push({
      label: criteria.accessFare !== null ? '受取・返却の往復交通費（入力）' : '受取・返却の電車/バス代目安（1名分）',
      yen: estLocalAccess,
      kind: criteria.accessFare !== null ? 'input' : 'estimate',
    });
  }
  if (criteria.toll !== null && criteria.toll > 0) {
    katamichiCosts.push({ label: '高速道路料金（手入力）', yen: Math.round(criteria.toll), kind: 'input' });
  }

  const katamichiTotal = katamichiCosts.reduce((sum, c) => sum + (c.yen ?? 0), 0);
  const people = Math.max(1, Math.round(criteria.people || 1));
  const katamichiPerPerson = Math.ceil(katamichiTotal / people);

  // Reference car-share benchmark (e.g. Times Car Basic class: 24h ¥6,600 / 48h ¥13,200 + ¥20/km distance fee; fuel included)
  // Higher class vehicles (minivan / luxury) roughly +¥2,200/24h
  const carShareBasePer24h = listing.luxury ? 9900 : listing.body === 'ミニバン' || listing.body === 'SUV' ? 8800 : 6600;
  const carShareRefTotal = carShareBasePer24h * days + Math.round(driveKm * 20);
  const carShareRefPerPerson = Math.ceil(carShareRefTotal / people);

  // Reference regular 24h/48h rental benchmark (base + fuel)
  const normalBasePer24h = listing.luxury ? 16500 : listing.body === 'ミニバン' ? 13200 : 7700;
  const normalRentalRefTotal = normalBasePer24h * days + (fuel.yen ?? 0);

  const savingsVsCarShare = carShareRefTotal - katamichiTotal;

  return {
    hoursTier,
    driveKm,
    katamichiCosts,
    katamichiTotal,
    katamichiPerPerson,
    carShareRefTotal,
    carShareRefPerPerson,
    normalRentalRefTotal,
    savingsVsCarShare,
    note: 'カーシェア（24時間パック＋距離料金20円/km・燃料込）および通常レンタカーは一般的な参考目安です。実際の料金は各社のプラン・クラス・割引により異なります。',
  };
}

export function draPlaUrl(): string {
  return 'https://www.driveplaza.com/dp/SearchTop';
}
