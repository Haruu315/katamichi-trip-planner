import type {
  Criteria,
  Leg,
  Listing,
  LocalDaytripDeal,
  Place,
  Plan,
  Point,
  Pricing,
  RelaxationSuggestion,
  ReturnOption,
  SearchResponse,
  Shop,
} from './models.js';
import {
  estimateRoad,
  googleMapsTransitUrl,
  haversineKm,
  resolvePlace,
  shopPoint,
} from './geo.js';
import { compareWithCarShare, computeRentalLegCosts, DEFAULT_PRICING, summarizePlanCosts } from './pricing.js';
import { SIGHTSEEING_SPOTS } from './spots.js';
import { active, clock, dayStart, hoursOn, isoDay, minute, plusDays, shortDay } from './time.js';
import { comparable, estimatedEfficiency, matchesVehicle } from './vehicles.js';

type RouteState = {
  currentShop: Shop;
  currentPoint: Point;
  currentTime: number;
  legs: Leg[];
  usedListingIds: Set<string>;
  visitedAreas: Set<string>;
  driveMinutes: number;
  accessKm: number;
  desiredCarUsed: boolean;
  startTime: number;
};

const MAX_TRANSFER_KM = 35;
const WALK_THRESHOLD_KM = 1.5;
const MAX_RETURN_CANDIDATES_PER_LISTING = 3;
const MAX_SEARCH_STATES = 600;
const BEAM_WIDTH = 45;

function placeMatchesText(shop: Shop | Place, query: string): boolean {
  if (!query.trim()) return true;
  const q = comparable(query.trim());
  const qStem = comparable(query.trim() === '京都' ? '京都' : query.trim().replace(/(?:駅|市|区|府|県|都)$/, ''));
  const fields =
    'company' in shop
      ? [shop.name, shop.company, shop.prefecture ?? '', shop.city ?? '', shop.address ?? '']
      : [shop.name, shop.subtitle];
  return fields.some(f => {
    // Prevent "東京都" from falsely matching "京都" (e.g. destination/via/avoid = 京都)
    const sanitized =
      qStem === '京都' || q === '京都'
        ? comparable(f).replace(/東京都/g, '')
        : comparable(f);
    return sanitized.includes(q) || (qStem.length >= 2 && sanitized.includes(qStem));
  });
}

function areaKey(shop: Shop): string {
  return `${shop.prefecture ?? ''}:${shop.city ?? shop.name.slice(0, 4)}`;
}

function representativeReturnShops(listing: Listing, targetPoint: Point | null): Shop[] {
  if (listing.returns.length === 0) return [];
  const withCoords = listing.returns.filter(s => shopPoint(s) !== null);
  const pool = withCoords.length > 0 ? withCoords : listing.returns;

  if (targetPoint && withCoords.length > 0) {
    const sorted = [...withCoords].sort(
      (a, b) => haversineKm(shopPoint(a)!, targetPoint) - haversineKm(shopPoint(b)!, targetPoint),
    );
    // Keep closest + up to 2 spatially distinct shops
    const picked: Shop[] = [sorted[0]!];
    for (const s of sorted.slice(1)) {
      if (picked.length >= MAX_RETURN_CANDIDATES_PER_LISTING) break;
      const pt = shopPoint(s)!;
      if (picked.every(p => haversineKm(shopPoint(p)!, pt) >= 12)) {
        picked.push(s);
      }
    }
    return picked;
  }

  // Otherwise pick geographically diverse shops (preferring major stations/hubs first)
  const sorted = [...pool].sort((a, b) => {
    const score = (s: Shop) => (s.name.includes('駅') ? 2 : 0) + (s.name.includes('新幹線') ? 1 : 0);
    return score(b) - score(a);
  });
  const picked: Shop[] = [];
  for (const s of sorted) {
    if (picked.length >= MAX_RETURN_CANDIDATES_PER_LISTING) break;
    const pt = shopPoint(s);
    if (!pt || picked.every(p => !shopPoint(p) || haversineKm(shopPoint(p)!, pt) >= 15)) {
      picked.push(s);
    }
  }
  return picked.length > 0 ? picked : pool.slice(0, 1);
}

function scheduleWithinHours(
  earliestMs: number,
  shop: Shop,
  minDay: string,
  maxDay: string,
): { time: number; assumedHours: boolean } | null {
  const startDate = isoDay(earliestMs);
  const effectiveStart = startDate > minDay ? startDate : minDay;
  if (effectiveStart > maxDay) return null;

  // Check up to 7 days inside [effectiveStart, maxDay]
  let curDay = effectiveStart;
  for (let i = 0; i < 8 && curDay <= maxDay; i++) {
    const windows = hoursOn(shop.hours, curDay);
    if (windows.length > 0) {
      for (const [open, close] of windows) {
        // Need at least 30 min before close for pickup/return procedure
        const candidate = Math.max(earliestMs, open);
        if (candidate <= close - 30 * minute) {
          return { time: candidate, assumedHours: false };
        }
      }
    } else {
      // Unknown shop hours -> assume conservative 09:00-19:00 and flag check
      const open = dayStart(curDay) + 9 * 60 * minute;
      const close = dayStart(curDay) + 19 * 60 * minute;
      const candidate = Math.max(earliestMs, open);
      if (candidate <= close - 30 * minute) {
        return { time: candidate, assumedHours: true };
      }
    }
    curDay = plusDays(curDay, 1);
  }
  return null;
}

function checkReturnHours(returnTime: number, shop: Shop): { ok: boolean; assumed: boolean } {
  const d = isoDay(returnTime);
  const windows = hoursOn(shop.hours, d);
  if (windows.length === 0) {
    const h = (returnTime - dayStart(d)) / (60 * minute);
    return { ok: h >= 8 && h <= 20, assumed: true };
  }
  return {
    ok: windows.some(([open, close]) => returnTime >= open && returnTime <= close),
    assumed: false,
  };
}

export function filterListings(
  listings: Listing[],
  criteria: Criteria,
  originPlace: Place | null,
  today = isoDay(),
): Listing[] {
  return listings.filter(l => {
    if (!active(l, today)) return false;
    if (criteria.selected && l.id !== criteria.selected) return false;
    if (criteria.vehicle && !matchesVehicle(l, criteria.vehicle)) return false;
    if (criteria.body) {
      if (criteria.body === '高級車') {
        if (!l.luxury) return false;
      } else if (l.body !== criteria.body) {
        return false;
      }
    }
    if (criteria.seats !== null && l.seats !== null && l.seats < criteria.seats) return false;
    if (criteria.people > 1 && l.seats !== null && l.seats < criteria.people) return false;
    if (criteria.at && l.transmission === 'MT') return false;
    if (criteria.winter && l.winter !== true) return false;
    if (criteria.four && l.drivetrain !== '4WD') return false;
    if (criteria.power && l.power !== criteria.power) return false;
    if (criteria.minEfficiency !== null) {
      const eff = l.efficiency ?? estimatedEfficiency(l.vehicle, l.power);
      if (eff !== null && eff < criteria.minEfficiency) return false;
    }
    if (criteria.licenseYears !== null && l.licenseYears !== null && criteria.licenseYears < l.licenseYears) {
      return false;
    }
    if (criteria.from && l.end < criteria.from) return false;
    if (criteria.until && l.start > criteria.until) return false;
    if (criteria.avoid && (placeMatchesText(l.pickup, criteria.avoid) || l.returns.some(r => placeMatchesText(r, criteria.avoid)))) {
      return false;
    }
    if (originPlace?.point && criteria.mode === 'cars') {
      const pt = shopPoint(l.pickup);
      if (pt) {
        const km = haversineKm(originPlace.point, pt);
        if (criteria.accessKm !== null && km > criteria.accessKm) return false;
      }
    }
    return true;
  });
}

function buildReturnOptions(
  lastShop: Shop,
  returnTarget: Place,
  arrivalTime: number,
  allActive: Listing[],
  usedIds: Set<string>,
  criteria: Criteria,
  pricing: Pricing | null,
): ReturnOption[] {
  const options: ReturnOption[] = [];
  const lastPt = shopPoint(lastShop);
  const targetPt = returnTarget.point;

  // 1. Direct return rentals from nearby shops
  if (lastPt && targetPt) {
    const directRentals = allActive.filter(l => {
      if (usedIds.has(l.id)) return false;
      if (l.seats !== null && l.seats < criteria.people) return false;
      const pPt = shopPoint(l.pickup);
      if (!pPt || haversineKm(lastPt, pPt) > MAX_TRANSFER_KM) return false;
      return l.returns.some(r => {
        const rPt = shopPoint(r);
        return (rPt && haversineKm(rPt, targetPt) <= 45) || placeMatchesText(r, returnTarget.name);
      });
    });
    for (const l of directRentals.slice(0, 2)) {
      const base = (pricing ?? DEFAULT_PRICING).tiers[0]?.yen ?? 2200;
      options.push({
        kind: 'rental',
        label: `片道GO! 復路: ${l.label}`,
        summary: `${l.pickup.name} → ${l.returnLabel}（出発可能 ${shortDay(l.start)}〜${shortDay(l.end)}）`,
        estimatedYen: base,
        costKind: 'official',
        durationMinutes: null,
        bookingNote: l.phone ? `電話予約: ${l.phone}` : '公式ページで予約電話番号を確認',
      });
    }
  }

  // 2. User-entered public transit leg
  if (criteria.transitFare !== null || (criteria.transitDepart && criteria.transitArrive)) {
    const depM = clock(criteria.transitDepart);
    const arrM = clock(criteria.transitArrive);
    const dur = depM !== null && arrM !== null ? (arrM >= depM ? arrM - depM : arrM + 24 * 60 - depM) : null;
    options.push({
      kind: 'user-transit',
      label: `入力済みの公共交通機関（${criteria.transitFrom || lastShop.city || lastShop.name} → ${returnTarget.name}）`,
      summary: criteria.transitDepart && criteria.transitArrive ? `${criteria.transitDepart}発 → ${criteria.transitArrive}着` : 'ユーザー入力条件',
      estimatedYen: criteria.transitFare !== null ? criteria.transitFare * criteria.people : null,
      costKind: criteria.transitFare !== null ? 'input' : 'unknown',
      durationMinutes: dur,
      bookingNote: 'ユーザー入力の便・運賃を反映しています。',
    });
  }

  // 3. Honest reference options (never fabricating specific departure schedules)
  if (lastPt && targetPt && criteria.publicTransit) {
    const distKm = haversineKm(lastPt, targetPt);
    const fromName = lastShop.city ?? lastShop.prefecture ?? lastShop.name;
    const transitUrl = googleMapsTransitUrl(`${lastShop.name} ${lastShop.address ?? ''}`, returnTarget.name);

    if (distKm >= 120) {
      // Highway/night bus rough reference range
      const busPerPerson = Math.round((Math.min(11000, Math.max(2500, distKm * 12)) / 100)) * 100;
      options.push({
        kind: 'night-bus-ref',
        label: '高速バス・夜行バス（参考目安）',
        summary: `${fromName}周辺 → ${returnTarget.name}方面（直線約${Math.round(distKm)}km・実便は要検索）`,
        estimatedYen: busPerPerson * criteria.people,
        costKind: 'estimate',
        durationMinutes: Math.round((distKm * 1.25) / 62 * 60),
        bookingNote: '実在する便・空席・運賃は高速バス予約サイトやGoogle Mapsで確認してください。',
        externalUrl: transitUrl,
      });
    }
    const railPerPerson = Math.round((Math.max(400, distKm * 28) / 100)) * 100;
    options.push({
      kind: 'rail-ref',
      label: distKm >= 180 ? '新幹線・JR特急（参考目安）' : '鉄道・路線バス（参考目安）',
      summary: `${fromName}周辺 → ${returnTarget.name}方面（到着時刻 ${shortDay(isoDay(arrivalTime))}以降・要経路確認）`,
      estimatedYen: railPerPerson * criteria.people,
      costKind: 'estimate',
      durationMinutes: distKm >= 180 ? Math.round((distKm * 1.15) / 160 * 60) + 35 : Math.round((distKm * 1.2) / 42 * 60) + 15,
      bookingNote: 'リアルタイムダイヤ・料金は外部経路検索で確認してください。',
      externalUrl: transitUrl,
    });
  }

  return options;
}

function buildRelaxationSuggestions(
  criteria: Criteria,
  allListings: Listing[],
  today: string,
): RelaxationSuggestion[] {
  const suggestions: RelaxationSuggestion[] = [];
  const activeCount = allListings.filter(l => active(l, today)).length;
  if (activeCount === 0) return suggestions;

  if (criteria.accessKm !== null && criteria.accessKm < 80) {
    const nextKm = criteria.accessKm <= 25 ? 50 : 100;
    suggestions.push({
      label: `出発店舗の距離上限を ${nextKm}km に広げる`,
      patch: { accessKm: nextKm },
      reason: '周辺エリアの出発店舗を候補に含めます。',
    });
  }
  if (criteria.vehicle && !criteria.vehicle.startsWith('series:')) {
    const model = allListings.find(l => l.vehicle === criteria.vehicle);
    if (model && model.series !== model.vehicle) {
      suggestions.push({
        label: `希望車種をシリーズ全体（${model.series}）に広げる`,
        patch: { vehicle: `series:${model.series}` },
        reason: '同シリーズの別ボディタイプも候補になります。',
      });
    } else {
      suggestions.push({
        label: '希望車種の指定を解除して全車種から探す',
        patch: { vehicle: '' },
        reason: '現在掲載中の全車種から成立する経路を探します。',
      });
    }
  }
  if (criteria.days < 4) {
    suggestions.push({
      label: `最大旅行日数を ${criteria.days + 1}日間に延ばす`,
      patch: { days: criteria.days + 1 },
      reason: '乗り継ぎや復路の余裕が増えて成立しやすくなります。',
    });
  }
  if (criteria.home && !criteria.publicTransit) {
    suggestions.push({
      label: '復路の公共交通機関（新幹線・高速バス）併用を許可する',
      patch: { publicTransit: true },
      reason: '帰りの片道レンタカーがない区間でも旅行を成立させられます。',
    });
  }
  if (criteria.budget !== null) {
    suggestions.push({
      label: `1人あたり予算を ${(criteria.budget + 5000).toLocaleString()}円 に広げる`,
      patch: { budget: criteria.budget + 5000 },
      reason: '高速代や燃料費を含めた候補が増えます。',
    });
  }
  if (criteria.winter || criteria.four) {
    suggestions.push({
      label: '冬タイヤ・4WD条件を解除する',
      patch: { winter: false, four: false },
      reason: '装備の記載がない車両も含めて検索します。',
    });
  }
  if (criteria.from || criteria.until) {
    suggestions.push({
      label: '日程指定を解除して掲載期間全体から探す',
      patch: { from: '', until: '' },
      reason: '現在掲載中の全期間から成立する日程を発見します。',
    });
  }
  return suggestions.slice(0, 4);
}

function scoreAndExplainPlan(
  plan: Plan,
  criteria: Criteria,
  originPlace: Place | null,
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  if (plan.perPerson !== null) {
    score -= plan.perPerson / 400;
    if (criteria.budget !== null && plan.perPerson <= criteria.budget) {
      score += 25;
      reasons.push(`予算内（1人あたり約${plan.perPerson.toLocaleString()}円）`);
    } else {
      reasons.push(`1人あたり目安 ${plan.perPerson.toLocaleString()}円`);
    }
  }
  if (plan.returned) {
    score += 30;
    const rentalOnlyReturn = plan.legs.every(l => l.mode !== 'transit');
    reasons.push(rentalOnlyReturn ? '片道レンタカーで帰着まで完結' : '公共交通機関を併用して帰着可能');
  } else if (criteria.home) {
    score -= 40;
    reasons.push('帰着手段は別途確認が必要');
  }

  if (criteria.vehicle) {
    const matchedDesired = plan.legs.some(l => l.listing && matchesVehicle(l.listing, criteria.vehicle));
    if (matchedDesired) {
      score += 35;
      reasons.push('希望車種を利用');
    }
  }

  if (originPlace?.point && plan.access <= 15) {
    score += 18;
    reasons.push(`出発地から約${Math.round(plan.access)}km`);
  } else if (originPlace?.point && plan.access < 999) {
    score -= plan.access * 0.25;
    reasons.push(`出発店舗まで直線約${Math.round(plan.access)}km`);
  }

  if (plan.rentalCount >= 2) {
    reasons.push(`車両${plan.rentalCount}台を乗り継ぐ周遊構成`);
    if (criteria.mode === 'tour') score += plan.rentalCount * 10;
  }

  if (plan.checks.length <= 2) {
    score += 8;
  } else {
    score -= plan.checks.length * 1.5;
  }

  return { score, reasons: reasons.slice(0, 4) };
}

export function findLocalDaytripDeals(
  allListings: Listing[],
  criteria: Criteria,
  originPlace: Place | null,
  returnPlace: Place | null,
  pricing: Pricing | null,
  today = isoDay(),
): LocalDaytripDeal[] {
  const activePool = filterListings(allListings, { ...criteria, mode: 'discover', accessKm: null }, originPlace, today);
  const maxReturnKm = criteria.localReturnMaxKm ?? 100;
  const maxPickupKm = criteria.accessKm ?? Math.max(70, Math.round(maxReturnKm * 0.85));
  const driveKm = Math.max(20, criteria.freeDriveKm ?? 200);
  const hoursTier: 24 | 48 = criteria.days >= 2 ? 48 : 24;

  // Allow independent pickup area (origin) and desired return area (returnTo, e.g. user's hometown station)
  const hasSeparateReturn = Boolean(criteria.returnTo.trim() && returnPlace?.point);
  const deals: LocalDaytripDeal[] = [];

  for (const listing of activePool) {
    const pPt = shopPoint(listing.pickup);
    if (!pPt || listing.returns.length === 0) continue;

    const pickupAnchor = originPlace?.point ?? pPt;
    const returnAnchor = returnPlace?.point ?? originPlace?.point ?? pPt;

    const pickupFromOriginKm = originPlace?.point ? Math.round(haversineKm(originPlace.point, pPt) * 10) / 10 : null;
    if (pickupFromOriginKm !== null && pickupFromOriginKm > maxPickupKm) continue;

    // Score every return shop by distance to returnAnchor (preferred return area) AND distance to pickup shop
    const scoredReturns = listing.returns
      .map(shop => {
        const rPt = shopPoint(shop);
        if (!rPt) return null;
        const distToReturnAnchor = haversineKm(returnAnchor, rPt);
        const distPickupToReturn = haversineKm(pPt, rPt);
        return { shop, distToReturnAnchor, distPickupToReturn };
      })
      .filter((x): x is { shop: Shop; distToReturnAnchor: number; distPickupToReturn: number } => x !== null);

    if (scoredReturns.length === 0) continue;

    const byReturnAnchor = [...scoredReturns].sort((a, b) => a.distToReturnAnchor - b.distToReturnAnchor);
    const byPickup = [...scoredReturns].sort((a, b) => a.distPickupToReturn - b.distPickupToReturn);

    const nearbyReturns = byReturnAnchor.filter(
      x => x.distToReturnAnchor <= maxReturnKm || (!originPlace?.point && !hasSeparateReturn && x.distPickupToReturn <= maxReturnKm),
    );
    if (nearbyReturns.length === 0) continue;

    const best = nearbyReturns[0]!;
    const closestToPickupEntry = byPickup[0]!;
    const returnToOriginKm = (returnPlace?.point || originPlace?.point)
      ? Math.round(best.distToReturnAnchor * 10) / 10
      : null;
    const pickupToReturnKm = Math.round(closestToPickupEntry.distPickupToReturn * 10) / 10;

    const refCloseKm = returnToOriginKm !== null
      ? Math.max(pickupFromOriginKm ?? 0, returnToOriginKm)
      : pickupToReturnKm;
    const proximityTier: LocalDaytripDeal['proximityTier'] =
      refCloseKm <= 35 ? 'very-close' : refCloseKm <= 75 ? 'close' : 'suburban';

    const comparison = compareWithCarShare(
      driveKm,
      hoursTier,
      listing,
      criteria,
      pricing,
      pickupFromOriginKm,
      returnToOriginKm ?? pickupToReturnKm,
    );

    if (criteria.budget !== null && comparison.katamichiPerPerson > criteria.budget) {
      continue;
    }

    const spotRadiusKm = Math.max(45, Math.min(240, driveKm * 0.55));
    const reachableSpots = SIGHTSEEING_SPOTS.filter(s => haversineKm(pickupAnchor, s.point) <= spotRadiusKm)
      .sort((a, b) => haversineKm(pickupAnchor, a.point) - haversineKm(pickupAnchor, b.point))
      .slice(0, 4);

    // Collect distinct nearby return shops AND all distinct return cities (never hiding valid cities like 相模原市!)
    const distinctShops: Shop[] = [];
    for (const item of nearbyReturns) {
      if (distinctShops.length >= 4) break;
      if (distinctShops.every(s => s.city !== item.shop.city || distinctShops.length < 2)) {
        distinctShops.push(item.shop);
      }
    }
    const returnCities = Array.from(
      new Set(
        byReturnAnchor
          .map(x => (x.shop.city ?? x.shop.name.replace(/店$/, '')).replace(/^.+?[都道府県]/, ''))
          .filter(Boolean),
      ),
    );

    const checks: string[] = [];
    if (listing.seats === null) checks.push('乗車定員は予約電話時に店舗へ確認が必要');
    if (best.shop.notes) checks.push(`返却店舗備考：${best.shop.notes}`);
    checks.push(`出発から${hoursTier}時間以内に指定返却店舗（${best.shop.name}等）へ返却必須（超過時は一般料金差額発生）`);
    checks.push('ガソリン満タン返し（距離料金なし）');

    deals.push({
      id: `local-${listing.id}-${best.shop.id}`,
      listing,
      returnShop: best.shop,
      closestReturnToPickup: closestToPickupEntry.shop,
      nearbyReturnShops: distinctShops,
      returnCities,
      nearbyReturnCount: nearbyReturns.length,
      pickupFromOriginKm,
      returnToOriginKm,
      pickupToReturnKm,
      proximityTier,
      comparison,
      reachableSpots,
      checks,
    });
  }

  deals.sort((a, b) => {
    if (criteria.sort === 'cheap') {
      return a.comparison.katamichiPerPerson - b.comparison.katamichiPerPerson;
    }
    if (criteria.sort === 'access') {
      const da = (a.pickupFromOriginKm ?? 0) + (a.returnToOriginKm ?? a.pickupToReturnKm);
      const db = (b.pickupFromOriginKm ?? 0) + (b.returnToOriginKm ?? b.pickupToReturnKm);
      return da - db;
    }
    if (criteria.sort === 'new') {
      return b.listing.firstSeen.localeCompare(a.listing.firstSeen);
    }
    // When user specifies desired return area (returnTo), weight return proximity higher so hometown-close returns always rise to top
    if (hasSeparateReturn) {
      const scoreA = (a.returnToOriginKm ?? 999) * 1.2 + (a.pickupFromOriginKm ?? 0) * 0.5;
      const scoreB = (b.returnToOriginKm ?? 999) * 1.2 + (b.pickupFromOriginKm ?? 0) * 0.5;
      if (Math.abs(scoreA - scoreB) > 2) return scoreA - scoreB;
    }
    const distA = (a.pickupFromOriginKm ?? 0) + (a.returnToOriginKm ?? a.pickupToReturnKm);
    const distB = (b.pickupFromOriginKm ?? 0) + (b.returnToOriginKm ?? b.pickupToReturnKm);
    if (Math.abs(distA - distB) > 6) return distA - distB;
    return b.comparison.savingsVsCarShare - a.comparison.savingsVsCarShare;
  });

  return deals;
}

export function searchTrips(
  allListings: Listing[],
  criteria: Criteria,
  pricing: Pricing | null,
  today = isoDay(),
): SearchResponse {
  const allShops: Shop[] = [];
  for (const l of allListings) {
    allShops.push(l.pickup, ...l.returns);
  }
  const customPoint: Point | null =
    criteria.originLat != null && criteria.originLon != null
      ? [criteria.originLat, criteria.originLon]
      : null;

  const originPlace = resolvePlace(criteria.origin, allShops, customPoint);
  const destinationPlace = criteria.destination ? resolvePlace(criteria.destination, allShops) : null;
  const returnPlace = criteria.returnTo
    ? resolvePlace(criteria.returnTo, allShops)
    : originPlace;

  const activeListings = allListings.filter(l => active(l, today));
  const matchedListings = filterListings(allListings, criteria, originPlace, today);
  const warnings: string[] = [];

  // Sort matchedListings for 'cars' mode
  const sortedListings = [...matchedListings].sort((a, b) => {
    if (criteria.sort === 'access' && originPlace?.point) {
      const da = shopPoint(a.pickup) ? haversineKm(originPlace.point, shopPoint(a.pickup)!) : 9999;
      const db = shopPoint(b.pickup) ? haversineKm(originPlace.point, shopPoint(b.pickup)!) : 9999;
      return da - db;
    }
    if (criteria.sort === 'new') {
      return b.firstSeen.localeCompare(a.firstSeen);
    }
    if (originPlace?.point) {
      const da = shopPoint(a.pickup) ? haversineKm(originPlace.point, shopPoint(a.pickup)!) : 9999;
      const db = shopPoint(b.pickup) ? haversineKm(originPlace.point, shopPoint(b.pickup)!) : 9999;
      if (Math.abs(da - db) > 3) return da - db;
    }
    return a.start.localeCompare(b.start);
  });

  // For trip planning modes (and also to show trip candidates on 'cars' / 'discover'), run constrained graph search
  const rule = pricing ?? DEFAULT_PRICING;
  const maxCars = Math.max(1, Math.min(5, criteria.cars || 5));
  const mustReturn = criteria.mode === 'return' || criteria.home;
  const maxTripMinutes = Math.max(1, criteria.days) * 24 * 60;
  const maxDriveMinutes = Math.max(2, criteria.maxDrive) * 60 * Math.max(1, criteria.days);
  const maxAccessKm = criteria.accessKm ?? (originPlace?.point ? 90 : null);

  // Eligible listings for chaining (respecting safety/capacity/equipment constraints, while allowing non-desired vehicles on secondary legs)
  const chainPool = activeListings.filter(l => {
    if (l.seats !== null && l.seats < criteria.people) return false;
    if (criteria.seats !== null && l.seats !== null && l.seats < criteria.seats) return false;
    if (criteria.at && l.transmission === 'MT') return false;
    if (criteria.winter && l.winter !== true) return false;
    if (criteria.four && l.drivetrain !== '4WD') return false;
    if (criteria.licenseYears !== null && l.licenseYears !== null && criteria.licenseYears < l.licenseYears) {
      return false;
    }
    if (criteria.avoid && (placeMatchesText(l.pickup, criteria.avoid) || l.returns.some(r => placeMatchesText(r, criteria.avoid)))) {
      return false;
    }
    return true;
  });

  // Collect all active listings matching desired vehicle nationwide (for feeder routing & transit-approach discovery)
  const desiredNationwide = criteria.vehicle
    ? chainPool.filter(l => matchesVehicle(l, criteria.vehicle))
    : [];
  const desiredPickupPoints = desiredNationwide
    .map(l => shopPoint(l.pickup))
    .filter((pt): pt is Point => pt !== null);

  // Pick initial candidate first legs
  let seedListings = chainPool.filter(l => {
    if (criteria.selected && l.id !== criteria.selected) return false;
    if (criteria.from && l.end < criteria.from) return false;
    if (criteria.until && l.start > criteria.until) return false;
    if (originPlace) {
      const pt = shopPoint(l.pickup);
      if (originPlace.point && pt && maxAccessKm !== null) {
        if (haversineKm(originPlace.point, pt) > maxAccessKm) return false;
      } else if (!originPlace.point && !placeMatchesText(l.pickup, originPlace.name)) {
        return false;
      }
    }
    if (criteria.vehicle) {
      // Allow either: (1) leg 1 itself is the desired vehicle, OR (2) leg 1 is a feeder rental delivering near a desired vehicle's pickup shop!
      if (matchesVehicle(l, criteria.vehicle)) return true;
      if (desiredPickupPoints.length === 0 || maxCars < 2) return false;
      return l.returns.some(r => {
        const rPt = shopPoint(r);
        return rPt !== null && desiredPickupPoints.some(dp => haversineKm(rPt, dp) <= MAX_TRANSFER_KM);
      });
    }
    if (criteria.body) {
      if (criteria.body === '高級車' && !l.luxury) return false;
      if (criteria.body !== '高級車' && l.body !== criteria.body) return false;
    }
    if (criteria.power && l.power !== criteria.power) return false;
    return true;
  });

  // Sort seeds: direct desired-vehicle matches first, then feeder rentals, then proximity to origin
  seedListings.sort((a, b) => {
    if (criteria.vehicle) {
      const am = matchesVehicle(a, criteria.vehicle) ? 0 : 1;
      const bm = matchesVehicle(b, criteria.vehicle) ? 0 : 1;
      if (am !== bm) return am - bm;
    }
    if (originPlace?.point) {
      const da = shopPoint(a.pickup) ? haversineKm(originPlace.point, shopPoint(a.pickup)!) : 9999;
      const db = shopPoint(b.pickup) ? haversineKm(originPlace.point, shopPoint(b.pickup)!) : 9999;
      return da - db;
    }
    return a.start.localeCompare(b.start);
  });
  seedListings = seedListings.slice(0, 40);

  const plans: Plan[] = [];
  let exploredStates = 0;
  let truncated = false;

  const minSearchDay = criteria.from && criteria.from > today ? criteria.from : today;
  const maxSearchDay = criteria.until || plusDays(minSearchDay, Math.max(14, criteria.days + 10));

  // Build initial states (depth 1)
  let frontier: RouteState[] = [];

  for (const listing of seedListings) {
    const pickupPt = shopPoint(listing.pickup);
    if (!pickupPt) continue;
    const accessKm = originPlace?.point ? Math.round(haversineKm(originPlace.point, pickupPt) * 10) / 10 : 0;
    const earliestDay = listing.start > minSearchDay ? listing.start : minSearchDay;
    const latestStartDay = listing.end < maxSearchDay ? listing.end : maxSearchDay;
    if (earliestDay > latestStartDay) continue;

    const scheduled = scheduleWithinHours(dayStart(earliestDay) + 9 * 60 * minute, listing.pickup, earliestDay, latestStartDay);
    if (!scheduled) continue;

    const targetForReturns =
      criteria.vehicle && !matchesVehicle(listing, criteria.vehicle) && desiredPickupPoints.length > 0
        ? desiredPickupPoints[0]!
        : criteria.mode === 'destination' && destinationPlace?.point
          ? destinationPlace.point
          : returnPlace?.point ?? null;
    const retShops = representativeReturnShops(listing, targetForReturns);

    for (const retShop of retShops) {
      const retPt = shopPoint(retShop);
      if (!retPt) continue;
      const road = estimateRoad(pickupPt, retPt, criteria.road);
      const restBlocks = Math.floor(road.minutes / 120);
      const restMin = restBlocks * criteria.rest;
      const sightMin = criteria.sightseeing;
      const legDuration = road.minutes + restMin + sightMin + 30; // +30m pickup/return handover
      if (legDuration > rule.maxHours * 60) continue;
      if (road.minutes > maxDriveMinutes) continue;

      const endMs = scheduled.time + legDuration * minute;
      const retHours = checkReturnHours(endMs, retShop);
      const checks: string[] = [];
      if (scheduled.assumedHours) checks.push(`${listing.pickup.name}の営業時間は公式店舗一覧で確認が必要`);
      if (retHours.assumed) checks.push(`${retShop.name}の返却営業時間は事前確認が必要`);
      if (!retHours.ok && !retHours.assumed) {
        // Shift return within 48h to next open window if overnight allowed
        if (!criteria.overnight) continue;
        const nextOpen = scheduleWithinHours(endMs, retShop, isoDay(endMs), plusDays(isoDay(scheduled.time), 2));
        if (!nextOpen || nextOpen.time - scheduled.time > rule.maxHours * 60 * minute) continue;
      }
      if (listing.seats === null) checks.push(`${listing.label}の乗車定員は店舗確認が必要`);
      if (isoDay(endMs) > listing.end) checks.push(`返却予定日（${shortDay(isoDay(endMs))}）が出発可能期間終了日（${shortDay(listing.end)}）をまたぐため返却期限を店舗確認`);
      if (road.source === 'estimate') checks.push('走行距離・時間は直線距離からの概算（実道路は外部地図で確認）');
      if (originPlace && accessKm > 0) checks.push(`出発地から${listing.pickup.name}まで直線約${accessKm}km（公共交通所要時間は外部経路検索で確認）`);

      const legCosts = computeRentalLegCosts(listing, Math.round((endMs - scheduled.time) / minute), road, criteria, pricing);
      const leg: Leg = {
        mode: 'rental',
        from: listing.pickup,
        to: retShop,
        start: scheduled.time,
        end: endMs,
        road,
        listing,
        costs: legCosts,
        checks,
        rest: restMin,
        sightseeing: sightMin,
      };

      frontier.push({
        currentShop: retShop,
        currentPoint: retPt,
        currentTime: endMs,
        legs: [leg],
        usedListingIds: new Set([listing.id]),
        visitedAreas: new Set([areaKey(listing.pickup), areaKey(retShop)]),
        driveMinutes: road.minutes,
        accessKm,
        desiredCarUsed: !criteria.vehicle || matchesVehicle(listing, criteria.vehicle),
        startTime: scheduled.time,
      });
    }
  }

  // Also seed transit-approach states when user requested a specific vehicle (e.g. クラウン/アルファード)
  // that is currently available in another city (e.g. 京都発→東京行きのアルファードに東京からバス/新幹線で向かって乗って帰る!)
  if (criteria.vehicle && originPlace?.point && criteria.publicTransit && desiredNationwide.length > 0) {
    for (const listing of desiredNationwide.slice(0, 8)) {
      const pickupPt = shopPoint(listing.pickup);
      if (!pickupPt) continue;
      const distToPickup = haversineKm(originPlace.point, pickupPt);
      if (maxAccessKm !== null && distToPickup <= maxAccessKm) continue; // already covered directly
      const earliestDay = listing.start > minSearchDay ? listing.start : minSearchDay;
      const latestStartDay = listing.end < maxSearchDay ? listing.end : maxSearchDay;
      if (earliestDay > latestStartDay) continue;

      const approachMinutes =
        distToPickup >= 180
          ? Math.round((distToPickup * 1.15) / 145 * 60) + 45
          : Math.round((distToPickup * 1.2) / 50 * 60) + 25;
      const approachFarePerPerson =
        distToPickup >= 150
          ? Math.round((Math.min(12500, Math.max(3000, distToPickup * 14)) / 100)) * 100
          : Math.round((Math.max(500, distToPickup * 26) / 100)) * 100;

      const scheduled = scheduleWithinHours(
        dayStart(earliestDay) + 11 * 60 * minute,
        listing.pickup,
        earliestDay,
        latestStartDay,
      );
      if (!scheduled) continue;
      const approachStart = scheduled.time - (approachMinutes + 30) * minute;

      const approachLeg: Leg = {
        mode: 'transit',
        from: originPlace,
        to: listing.pickup,
        start: approachStart,
        end: scheduled.time - 15 * minute,
        road: { km: Math.round(distToPickup * 1.15), minutes: approachMinutes, source: 'estimate' },
        listing: null,
        costs: [
          {
            label: `${listing.label}の貸出店舗へのアクセス目安（高速バス・鉄道等・${criteria.people}名）`,
            yen: approachFarePerPerson * criteria.people,
            kind: 'estimate',
          },
        ],
        checks: [
          `希望車種（${listing.label}）は${listing.pickup.prefecture ?? ''}${listing.pickup.name}発のため、往路アクセス便・運賃は公式サイトで確認が必要`,
        ],
        rest: 0,
        sightseeing: 0,
      };

      const retShops = representativeReturnShops(listing, returnPlace?.point ?? null).slice(0, 2);
      for (const retShop of retShops) {
        const retPt = shopPoint(retShop);
        if (!retPt) continue;
        const road = estimateRoad(pickupPt, retPt, criteria.road);
        const restMin = Math.floor(road.minutes / 120) * criteria.rest;
        const legDur = road.minutes + restMin + criteria.sightseeing + 30;
        if (legDur > rule.maxHours * 60) continue;
        const endMs = scheduled.time + legDur * minute;
        if (endMs - approachStart > maxTripMinutes * minute) continue;

        const rentalLeg: Leg = {
          mode: 'rental',
          from: listing.pickup,
          to: retShop,
          start: scheduled.time,
          end: endMs,
          road,
          listing,
          costs: computeRentalLegCosts(listing, Math.round((endMs - scheduled.time) / minute), road, criteria, pricing),
          checks: [
            ...(listing.seats === null ? [`${listing.label}の乗車定員は店舗確認が必要`] : []),
            '走行距離・時間は直線距離からの概算（実道路は外部地図で確認）',
          ],
          rest: restMin,
          sightseeing: criteria.sightseeing,
        };

        frontier.push({
          currentShop: retShop,
          currentPoint: retPt,
          currentTime: endMs,
          legs: [approachLeg, rentalLeg],
          usedListingIds: new Set([listing.id]),
          visitedAreas: new Set([areaKey(listing.pickup), areaKey(retShop)]),
          driveMinutes: road.minutes,
          // User boards public transit directly from originPlace, so local pickup access penalty is 0
          accessKm: 0,
          desiredCarUsed: true,
          startTime: approachStart,
        });
      }
    }
  }

  // Helper to evaluate & record a state as a candidate Plan
  const tryEmitPlan = (state: RouteState, appendTransitReturn = false) => {
    // If user requested a specific vehicle, only emit plans that actually ride that vehicle on at least one leg!
    if (criteria.vehicle && !state.desiredCarUsed) return;
    const legs = [...state.legs];
    let endTime = state.currentTime;
    let returned = false;

    const targetReturn = returnPlace;
    const isNearReturn = (pt: Point, shop: Shop): boolean => {
      if (!targetReturn) return false;
      if (targetReturn.point) return haversineKm(pt, targetReturn.point) <= 45;
      return placeMatchesText(shop, targetReturn.name);
    };

    if (targetReturn && isNearReturn(state.currentPoint, state.currentShop)) {
      returned = true;
    }

    // Check destination constraint if destination mode or destination specified
    if (criteria.destination && destinationPlace) {
      const visitsDest = legs.some(l => {
        if (l.mode !== 'rental') return false;
        const toPt = shopPoint(l.to);
        if (destinationPlace.point && toPt && haversineKm(toPt, destinationPlace.point) <= 50) return true;
        return placeMatchesText(l.to, criteria.destination);
      });
      if (!visitsDest) return;
    }

    // Check via city constraint
    if (criteria.via.trim()) {
      const visitsVia = legs.some(
        l => placeMatchesText(l.from, criteria.via) || placeMatchesText(l.to, criteria.via),
      );
      if (!visitsVia) return;
    }

    // If not yet returned and appendTransitReturn requested (when publicTransit is allowed)
    if (!returned && appendTransitReturn && targetReturn && criteria.publicTransit) {
      const targetPt = targetReturn.point;
      const distKm = targetPt ? haversineKm(state.currentPoint, targetPt) : 0;
      if (distKm > 15) {
        const hasUserTransit = criteria.transitFare !== null || (criteria.transitDepart && criteria.transitArrive);
        const depM = clock(criteria.transitDepart);
        const arrM = clock(criteria.transitArrive);
        const userDur =
          depM !== null && arrM !== null
            ? arrM >= depM
              ? arrM - depM
              : arrM + 24 * 60 - depM
            : null;
        const estMinutes =
          userDur ??
          (distKm >= 180 ? Math.round((distKm * 1.2) / 145 * 60) + 40 : Math.round((distKm * 1.2) / 45 * 60) + 20);
        const estFarePerPerson =
          criteria.transitFare ??
          (distKm >= 150
            ? Math.round((Math.min(11500, Math.max(2800, distKm * 13)) / 100)) * 100
            : Math.round((Math.max(450, distKm * 25) / 100)) * 100);
        const totalFare = estFarePerPerson * criteria.people;
        const transitStart = state.currentTime + 45 * minute;
        const transitEnd = transitStart + estMinutes * minute;
        if (transitEnd - state.startTime > maxTripMinutes * minute) return;

        legs.push({
          mode: 'transit',
          from: state.currentShop,
          to: targetReturn,
          start: transitStart,
          end: transitEnd,
          road: { km: Math.round(distKm * 1.15), minutes: estMinutes, source: hasUserTransit ? 'input' : 'estimate' },
          listing: null,
          costs: [
            {
              label: hasUserTransit
                ? `公共交通帰着（入力・${criteria.people}名）`
                : distKm >= 150
                  ? `帰着交通目安・高速バス等（概算・${criteria.people}名）`
                  : `帰着交通目安・鉄道等（概算・${criteria.people}名）`,
              yen: totalFare,
              kind: hasUserTransit ? 'input' : 'estimate',
            },
          ],
          checks: [
            hasUserTransit
              ? 'ユーザー入力の公共交通条件を使用しています。'
              : '帰着区間の公共交通機関は参考概算です。実在する便・運賃は公式サイトで確認してください。',
          ],
          rest: 0,
          sightseeing: 0,
        });
        endTime = transitEnd;
        returned = true;
      }
    }

    if (mustReturn && !returned) return;
    if (criteria.mode === 'tour' && state.usedListingIds.size < 2 && !appendTransitReturn) {
      // In tour mode, prioritize multi-car plans; single-car only if fallback
    }

    const totalMinutes = Math.round((endTime - state.startTime) / minute);
    if (totalMinutes > maxTripMinutes) return;

    const costSummary = summarizePlanCosts(legs, criteria);
    if (criteria.budget !== null && costSummary.perPerson !== null && costSummary.perPerson > criteria.budget) {
      return;
    }

    const rentalLegs = legs.filter(l => l.mode === 'rental');
    const checks = Array.from(new Set(legs.flatMap(l => l.checks)));
    if (criteria.drivers === 1 && state.driveMinutes > 360) {
      checks.push('運転者1名で累計運転時間が6時間を超えます。こまめな休憩・交代または宿泊を検討してください。');
    }
    if (criteria.licenseYears !== null && criteria.licenseYears < 1) {
      checks.push('免許取得1年未満の場合、店舗や車両クラスによって補償条件・貸出条件が異なる場合があります。');
    }

    const routeCities = legs
      .filter(l => l.mode === 'rental' || l.mode === 'transit')
      .map(l => ('city' in l.to ? l.to.city ?? l.to.prefecture ?? l.to.name : l.to.name));
    const altKey = `${rentalLegs.map(l => l.listing?.vehicle ?? '').join('>')}|${routeCities.join('>')}|${returned ? 'R' : 'O'}`;

    const returnOptions =
      targetReturn
        ? buildReturnOptions(
            state.currentShop,
            targetReturn,
            state.currentTime,
            activeListings,
            state.usedListingIds,
            criteria,
            pricing,
          )
        : undefined;

    const plan: Plan = {
      id: `plan-${legs.map(l => l.listing?.id ?? l.mode).join('-')}-${plans.length}`,
      legs,
      start: state.startTime,
      end: endTime,
      minutes: totalMinutes,
      drive: state.driveMinutes,
      access: state.accessKm,
      rentalCount: rentalLegs.length,
      costs: costSummary.costs,
      total: costSummary.total,
      perPerson: costSummary.perPerson,
      known: costSummary.known,
      checks,
      budgetRemaining: costSummary.budgetRemaining,
      returned,
      alternativeKey: altKey,
      reasons: [],
      returnOptions,
    };

    const evaluated = scoreAndExplainPlan(plan, criteria, originPlace);
    plan.reasons = evaluated.reasons;
    plans.push(plan);
  };

  // Multi-hop BFS/Beam expansion up to maxCars (up to 5 chained rentals!)
  for (let depth = 1; depth <= maxCars && frontier.length > 0; depth++) {
    // Emit valid plans at current depth
    for (const state of frontier) {
      const canEmitDirect =
        criteria.mode !== 'tour' || state.usedListingIds.size >= 2 || maxCars === 1;
      if (canEmitDirect) {
        tryEmitPlan(state, false);
        if ((mustReturn || criteria.mode === 'discover' || criteria.mode === 'destination') && returnPlace && criteria.publicTransit) {
          tryEmitPlan(state, true);
        }
      }
    }

    if (depth === maxCars) break;

    const nextFrontier: RouteState[] = [];
    for (const state of frontier) {
      if (exploredStates >= MAX_SEARCH_STATES) {
        truncated = true;
        break;
      }
      // If already returned in return mode and depth >= 2, no need to keep expanding
      if (criteria.mode === 'return' && returnPlace?.point && haversineKm(state.currentPoint, returnPlace.point) <= 35) {
        continue;
      }

      // Find next listings reachable from state.currentShop within MAX_TRANSFER_KM
      const nextCandidates = chainPool
        .filter(nextL => {
          if (state.usedListingIds.has(nextL.id)) return false;
          const pPt = shopPoint(nextL.pickup);
          if (!pPt) return false;
          const tKm = haversineKm(state.currentPoint, pPt);
          if (tKm > MAX_TRANSFER_KM) return false;
          const curDay = isoDay(state.currentTime);
          if (nextL.end < curDay) return false;
          if (nextL.start > plusDays(isoDay(state.startTime), criteria.days)) return false;
          return true;
        })
        .sort((a, b) => {
          // Strongly prioritize switching into the user's desired vehicle if not yet ridden!
          if (criteria.vehicle && !state.desiredCarUsed) {
            const am = matchesVehicle(a, criteria.vehicle) ? -100 : 0;
            const bm = matchesVehicle(b, criteria.vehicle) ? -100 : 0;
            if (am !== bm) return am - bm;
          }
          const da = haversineKm(state.currentPoint, shopPoint(a.pickup)!);
          const db = haversineKm(state.currentPoint, shopPoint(b.pickup)!);
          // In return mode on next step, boost cars heading back toward returnPlace
          if (returnPlace?.point) {
            const aHome = a.returns.some(r => shopPoint(r) && haversineKm(shopPoint(r)!, returnPlace.point!) <= 45) ? -20 : 0;
            const bHome = b.returns.some(r => shopPoint(r) && haversineKm(shopPoint(r)!, returnPlace.point!) <= 45) ? -20 : 0;
            if (aHome !== bHome) return aHome - bHome;
          }
          return da - db;
        })
        .slice(0, 8);

      for (const nextL of nextCandidates) {
        exploredStates++;
        if (exploredStates >= MAX_SEARCH_STATES) {
          truncated = true;
          break;
        }
        const nextPickupPt = shopPoint(nextL.pickup)!;
        const transferKm = Math.round(haversineKm(state.currentPoint, nextPickupPt) * 10) / 10;
        const isWalk = transferKm <= WALK_THRESHOLD_KM;
        const transferMinutes =
          criteria.transferMinutes ??
          (isWalk ? Math.max(10, Math.round(transferKm * 15) + 10) : Math.max(25, Math.round(transferKm * 2.5) + 20));
        const earliestPickup = state.currentTime + transferMinutes * minute;
        const maxTripEnd = state.startTime + maxTripMinutes * minute;
        if (earliestPickup >= maxTripEnd) continue;

        const scheduled = scheduleWithinHours(
          earliestPickup,
          nextL.pickup,
          nextL.start > isoDay(earliestPickup) ? nextL.start : isoDay(earliestPickup),
          nextL.end < isoDay(maxTripEnd) ? nextL.end : isoDay(maxTripEnd),
        );
        if (!scheduled) continue;
        if (scheduled.time >= maxTripEnd) continue;

        const transferLeg: Leg | null =
          state.currentShop.id === nextL.pickup.id
            ? null
            : {
                mode: isWalk ? 'walk' : 'transfer',
                from: state.currentShop,
                to: nextL.pickup,
                start: state.currentTime,
                end: scheduled.time,
                road: { km: transferKm, minutes: transferMinutes, source: criteria.transferMinutes ? 'input' : 'estimate' },
                listing: null,
                costs: isWalk
                  ? []
                  : [{ label: `店舗間移動目安（約${transferKm}km）`, yen: Math.round((Math.max(200, transferKm * 35)) / 10) * 10, kind: 'estimate' }],
                checks: isWalk
                  ? [`${state.currentShop.name}→${nextL.pickup.name} 徒歩目安約${transferKm}km`]
                  : [`${state.currentShop.name}→${nextL.pickup.name}（直線約${transferKm}km）の公共交通移動は事前確認が必要`],
                rest: 0,
                sightseeing: 0,
              };

        const targetPt =
          depth + 1 === maxCars && returnPlace?.point
            ? returnPlace.point
            : destinationPlace?.point ?? returnPlace?.point ?? null;
        const retShops = representativeReturnShops(nextL, targetPt).slice(0, 2);

        for (const retShop of retShops) {
          const retPt = shopPoint(retShop);
          if (!retPt) continue;
          const road = estimateRoad(nextPickupPt, retPt, criteria.road);
          const newDrive = state.driveMinutes + road.minutes;
          if (newDrive > maxDriveMinutes) continue;

          const restMin = Math.floor(road.minutes / 120) * criteria.rest;
          const legDur = road.minutes + restMin + criteria.sightseeing + 30;
          if (legDur > rule.maxHours * 60) continue;

          const endMs = scheduled.time + legDur * minute;
          if (endMs - state.startTime > maxTripMinutes * minute) continue;

          const nextKey = areaKey(retShop);
          // Prevent pointless looping back to an intermediate area unless it's the home/return target
          const isHomeTarget = returnPlace?.point && haversineKm(retPt, returnPlace.point) <= 45;
          if (state.visitedAreas.has(nextKey) && !isHomeTarget) continue;

          const checks: string[] = [];
          if (scheduled.assumedHours) checks.push(`${nextL.pickup.name}の営業時間は店舗確認が必要`);
          if (nextL.seats === null) checks.push(`${nextL.label}の乗車定員は店舗確認が必要`);
          if (isoDay(endMs) > nextL.end) checks.push(`返却予定日が出発可能期間終了日（${shortDay(nextL.end)}）を超えるため店舗確認が必要`);

          const rentalLeg: Leg = {
            mode: 'rental',
            from: nextL.pickup,
            to: retShop,
            start: scheduled.time,
            end: endMs,
            road,
            listing: nextL,
            costs: computeRentalLegCosts(nextL, Math.round((endMs - scheduled.time) / minute), road, criteria, pricing),
            checks,
            rest: restMin,
            sightseeing: criteria.sightseeing,
          };

          const newLegs = transferLeg ? [...state.legs, transferLeg, rentalLeg] : [...state.legs, rentalLeg];
          const newUsed = new Set(state.usedListingIds);
          newUsed.add(nextL.id);
          const newVisited = new Set(state.visitedAreas);
          newVisited.add(nextKey);

          nextFrontier.push({
            currentShop: retShop,
            currentPoint: retPt,
            currentTime: endMs,
            legs: newLegs,
            usedListingIds: newUsed,
            visitedAreas: newVisited,
            driveMinutes: newDrive,
            accessKm: state.accessKm,
            desiredCarUsed: state.desiredCarUsed || matchesVehicle(nextL, criteria.vehicle),
            startTime: state.startTime,
          });
        }
      }
    }

    // Beam pruning: keep diverse, promising states
    nextFrontier.sort((a, b) => {
      const aHome = returnPlace?.point && haversineKm(a.currentPoint, returnPlace.point) <= 45 ? 0 : 1;
      const bHome = returnPlace?.point && haversineKm(b.currentPoint, returnPlace.point) <= 45 ? 0 : 1;
      if (aHome !== bHome) return aHome - bHome;
      return a.driveMinutes - b.driveMinutes;
    });
    frontier = nextFrontier.slice(0, BEAM_WIDTH);
  }

  // Deduplicate near-identical plans by alternativeKey, keeping the best per route signature
  const bestByKey = new Map<string, Plan>();
  for (const p of plans) {
    const existing = bestByKey.get(p.alternativeKey);
    if (!existing) {
      bestByKey.set(p.alternativeKey, p);
      continue;
    }
    const pCost = p.perPerson ?? Infinity;
    const eCost = existing.perPerson ?? Infinity;
    if (pCost < eCost || (pCost === eCost && p.minutes < existing.minutes)) {
      bestByKey.set(p.alternativeKey, p);
    }
  }

  const deduped = Array.from(bestByKey.values()).map(p => ({ ...p, truncated }));

  // Sort according to criteria.sort
  deduped.sort((a, b) => {
    if (criteria.sort === 'cheap') {
      return (a.perPerson ?? Infinity) - (b.perPerson ?? Infinity);
    }
    if (criteria.sort === 'access') {
      return a.access - b.access || (a.perPerson ?? Infinity) - (b.perPerson ?? Infinity);
    }
    if (criteria.sort === 'time') {
      return a.minutes - b.minutes || (a.perPerson ?? Infinity) - (b.perPerson ?? Infinity);
    }
    if (criteria.sort === 'new') {
      const fa = a.legs.find(l => l.listing)?.listing?.firstSeen ?? '';
      const fb = b.legs.find(l => l.listing)?.listing?.firstSeen ?? '';
      return fb.localeCompare(fa);
    }
    if (criteria.sort === 'recommended') {
      // In tour mode, strongly surface multi-car plans (2+ cars) ahead of single-car fallbacks
      if (criteria.mode === 'tour') {
        const ma = a.rentalCount >= 2 ? 0 : 1;
        const mb = b.rentalCount >= 2 ? 0 : 1;
        if (ma !== mb) return ma - mb;
      }
    }
    // Recommended: transparent composite score
    const sa = scoreAndExplainPlan(a, criteria, originPlace).score;
    const sb = scoreAndExplainPlan(b, criteria, originPlace).score;
    return sb - sa;
  });

  const finalPlans = deduped.slice(0, 30);
  const localDeals = findLocalDaytripDeals(allListings, criteria, originPlace, returnPlace, pricing, today);
  if (truncated) {
    warnings.push('探索候補数が上限に達したため一部経路を枝刈りしました。条件を絞るとさらに精度が上がります。');
  }

  const isEmpty =
    criteria.mode === 'cars'
      ? sortedListings.length === 0
      : criteria.mode === 'local-daytrip'
        ? localDeals.length === 0
        : finalPlans.length === 0;

  const suggestions = isEmpty ? buildRelaxationSuggestions(criteria, allListings, today) : [];
  if (criteria.mode === 'local-daytrip' && localDeals.length === 0 && (criteria.localReturnMaxKm ?? 100) < 150) {
    suggestions.unshift({
      label: `返却店舗〜出発地の許容距離を ${Math.min(150, (criteria.localReturnMaxKm ?? 100) + 40)}km に広げる`,
      patch: { localReturnMaxKm: Math.min(150, (criteria.localReturnMaxKm ?? 100) + 40) },
      reason: '近隣県・少し広めの生活圏にある返却可能店舗も対象に含めます。',
    });
  }

  // Transparent diagnostics when requested vehicle has 0 local active hits:
  // 1) closedMatches: recently listed on official page but already marked show-entry-end (受付終了)
  // 2) nationwideMatches: currently open elsewhere in Japan (outside origin accessKm)
  // 3) similarAvailable: currently open cars in the same luxury / body tier
  const closedMatches = criteria.vehicle
    ? allListings.filter(l => l.closed && matchesVehicle(l, criteria.vehicle))
    : [];
  const localIds = new Set(sortedListings.map(l => l.id));
  const nationwideMatches = criteria.vehicle
    ? activeListings.filter(l => matchesVehicle(l, criteria.vehicle) && !localIds.has(l.id))
    : [];
  const requestedIsLuxury =
    criteria.vehicle === 'crown' ||
    criteria.vehicle === 'series:crown' ||
    criteria.vehicle.startsWith('crown-') ||
    criteria.vehicle === 'alphard' ||
    criteria.vehicle === 'vellfire' ||
    criteria.body === '高級車';
  const similarAvailable =
    criteria.vehicle && sortedListings.length === 0 && nationwideMatches.length === 0
      ? activeListings
          .filter(l => (requestedIsLuxury ? l.luxury : l.body !== null && l.body === criteria.body))
          .slice(0, 6)
      : [];

  return {
    listings: sortedListings,
    plans: finalPlans,
    localDeals,
    closedMatches,
    nationwideMatches,
    similarAvailable,
    totalListings: allListings.length,
    activeListings: activeListings.length,
    truncated,
    suggestions,
    originPlace,
    destinationPlace,
    returnPlace,
    warnings,
  };
}
