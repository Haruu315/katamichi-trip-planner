import * as cheerio from 'cheerio';
import { createHash } from 'node:crypto';
import type { Hours, Listing, Pricing, Shop } from './models.js';
import { OFFICIAL, prefectures } from './models.js';
import { inferApproximatePoint } from './geo.js';
import { clock, dateRange } from './time.js';
import { attributes, comparable, normalizeVehicle } from './vehicles.js';

export type ShoplistLink = {
  company: string;
  url: string;
  slug: string;
};

export type ParsedMainPage = {
  listings: Listing[];
  shoplistLinks: ShoplistLink[];
  pricing: Pricing;
  warnings: string[];
};

const cleanText = (s: string) => s.replace(/\s+/g, ' ').trim();

export function normalizeCompanyName(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[(（]株[)）]|株式会社/g, '')
    .replace(/返却可能店舗.*$/g, '')
    .replace(/\s+/g, '')
    .trim();
}

const COMPANY_PREF_MAP: [RegExp, string][] = [
  [/函館|札幌|北海道/, '北海道'],
  [/青森/, '青森県'],
  [/岩手/, '岩手県'],
  [/宮城|仙台/, '宮城県'],
  [/秋田/, '秋田県'],
  [/山形/, '山形県'],
  [/福島/, '福島県'],
  [/茨城/, '茨城県'],
  [/栃木/, '栃木県'],
  [/群馬/, '群馬県'],
  [/埼玉/, '埼玉県'],
  [/千葉/, '千葉県'],
  [/モビリティサービス|西東京|東京|多摩/, '東京都'],
  [/神奈川|横浜/, '神奈川県'],
  [/新潟/, '新潟県'],
  [/富山/, '富山県'],
  [/石川/, '石川県'],
  [/福井/, '福井県'],
  [/山梨/, '山梨県'],
  [/長野/, '長野県'],
  [/岐阜/, '岐阜県'],
  [/静岡|浜松/, '静岡県'],
  [/愛知|名古屋/, '愛知県'],
  [/三重/, '三重県'],
  [/滋賀/, '滋賀県'],
  [/京都/, '京都府'],
  [/大阪/, '大阪府'],
  [/兵庫|神戸/, '兵庫県'],
  [/奈良/, '奈良県'],
  [/和歌山/, '和歌山県'],
  [/鳥取/, '鳥取県'],
  [/島根/, '島根県'],
  [/岡山/, '岡山県'],
  [/広島/, '広島県'],
  [/山口/, '山口県'],
  [/徳島/, '徳島県'],
  [/香川/, '香川県'],
  [/愛媛/, '愛媛県'],
  [/高知/, '高知県'],
  [/福岡/, '福岡県'],
  [/佐賀/, '佐賀県'],
  [/長崎/, '長崎県'],
  [/熊本/, '熊本県'],
  [/大分/, '大分県'],
  [/宮崎/, '宮崎県'],
  [/鹿児島/, '鹿児島県'],
  [/沖縄/, '沖縄県'],
];

export function extractPrefectureFromText(text: string): string | null {
  for (const pref of prefectures) {
    if (text.includes(pref)) return pref;
  }
  for (const [re, pref] of COMPANY_PREF_MAP) {
    if (re.test(text)) return pref;
  }
  return null;
}

function parsePickupShop(rawStart: string, smallText: string): Shop {
  const normalized = cleanText(rawStart.replace(smallText, ''));
  const prefCityMatch = /[（(]\s*([^()\s）]+(?:都|道|府|県))\s*([^()）]*)[）)]/.exec(smallText);
  const prefecture = prefCityMatch?.[1] ?? extractPrefectureFromText(smallText) ?? extractPrefectureFromText(normalized);
  const city = prefCityMatch?.[2]?.trim() || null;

  // Split company and branch name: e.g., "トヨタレンタリース宮城 仙台駅西口店"
  const tokens = normalized.split(/\s+/);
  let company = tokens[0] ?? normalized;
  let name = tokens.slice(1).join(' ') || normalized;
  if (tokens.length >= 3 && /株式会社|トヨタ/.test(tokens[0] ?? '') && !tokens[0]?.includes('店')) {
    company = tokens[0]!;
    name = tokens.slice(1).join(' ');
  }
  const id = `pickup-${createHash('sha1').update(`${company}|${name}|${prefecture ?? ''}`).digest('hex').slice(0, 12)}`;
  const approximate = inferApproximatePoint({ name, prefecture, city });
  return {
    id,
    company,
    name,
    prefecture,
    city,
    address: null,
    phone: null,
    point: null,
    approximate,
    hours: [],
    notes: null,
    source: OFFICIAL,
  };
}

function splitCarAndNumber(rawCar: string): { carName: string; vehicleNumber: string | null } {
  const norm = rawCar.normalize('NFKC').replace(/\u3000/g, ' ').trim();
  // Pattern 1: "プロボックスHV 青森400わ2693" or "ヤリス 品川501わ1234"
  const plateMatch = /^(.+?)\s+([^\s]+\d{2,3}[ぁ-んァ-ンわ・]\d{1,4})$/.exec(norm);
  if (plateMatch) {
    return { carName: plateMatch[1]!.trim(), vehicleNumber: plateMatch[2]!.trim() };
  }
  // Pattern 2: "ノア車両番号3883" or "プロボックスバン車両番号3531"
  const numLabelMatch = /^(.+?)\s*車両番号\s*([A-Za-z0-9-]+)$/.exec(norm);
  if (numLabelMatch) {
    return { carName: numLabelMatch[1]!.trim(), vehicleNumber: `車両番号${numLabelMatch[2]}` };
  }
  // Pattern 3: "カローラスポーツHV2660" (trailing 4 digits)
  const trailingDigits = /^(.+?(?:HV|HEV|バン|クロス|スポーツ|ツーリング))(\d{4})$/i.exec(norm);
  if (trailingDigits) {
    return { carName: trailingDigits[1]!.trim(), vehicleNumber: trailingDigits[2]! };
  }
  // Pattern 4: generic space-separated identifier at end
  const parts = norm.split(/\s+/);
  if (parts.length >= 2 && /\d/.test(parts[parts.length - 1]!)) {
    return { carName: parts.slice(0, -1).join(' '), vehicleNumber: parts[parts.length - 1]! };
  }
  return { carName: norm, vehicleNumber: null };
}

export function parseToyotaMainHtml(html: string, fetchedAt: string): ParsedMainPage {
  const $ = cheerio.load(html);
  const warnings: string[] = [];

  // 1. Parse pricing info from .block_area_fee (defaulting to verified official rules when image-only)
  const feeText = cleanText($('.block_area_fee').text()).normalize('NFKC');
  const maxHoursMatch = /最大(\d+)時間/.exec(feeText);
  const waiverMatch = /免責補償料\s*([\d,]+)円/.exec(feeText);
  const oneWayIncluded = /ワンウェイ料金は、?基本料金に含まれます/.test(feeText);

  const pricing: Pricing = {
    // Official fee_24_img.png = 2,200円(税込), fee_48_img.png = 4,400円(税込)
    tiers: [
      { hours: 24, yen: 2200 },
      { hours: 48, yen: 4400 },
    ],
    maxHours: maxHoursMatch ? Number(maxHoursMatch[1]) : 48,
    waiverDaily: waiverMatch ? Number(waiverMatch[1]!.replace(/,/g, '')) : 1100,
    oneWayIncluded: feeText ? oneWayIncluded : true,
    source: OFFICIAL,
  };
  if (!feeText) {
    warnings.push('公式サイトの料金説明ブロック (.block_area_fee) を検出できませんでした。HTML構造が変更された可能性があります。');
  }

  // 2. Parse shoplist links
  const shoplistLinks: ShoplistLink[] = [];
  const seenLinks = new Set<string>();
  $('a[href*="shoplist/"]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    const company = cleanText($(el).text());
    if (!href || !company) return;
    const url = new URL(href, OFFICIAL).toString();
    if (seenLinks.has(url)) return;
    seenLinks.add(url);
    const slug = href.split('/').pop()?.replace(/\.html?$/i, '') ?? company;
    shoplistLinks.push({ company, url, slug });
  });
  if (shoplistLinks.length === 0) {
    warnings.push('返却可能店舗一覧 (shoplist/*.html) へのリンクを検出できませんでした。');
  }

  // Build lookup from normalized company name to shoplist URL
  const companyLinkMap = new Map<string, ShoplistLink>();
  for (const link of shoplistLinks) {
    companyLinkMap.set(comparable(normalizeCompanyName(link.company)), link);
  }

  // 3. Parse listings: prefer #service-items-shop-type-start to avoid the duplicate return-sorted list
  let items = $('#service-items-shop-type-start li.service-item');
  if (items.length === 0) {
    items = $('li.service-item');
    if (items.length > 0) {
      warnings.push('#service-items-shop-type-start が見つからなかったため全 li.service-item から重複排除して取得しました。');
    } else {
      warnings.push('掲載車両要素 (li.service-item) が0件です。公式サイトのHTML構造が変更されたか掲載がありません。');
    }
  }

  const listings: Listing[] = [];
  const dedupKeys = new Set<string>();

  items.each((_, el) => {
    const $item = $(el);
    const $body = $item.find('.service-item__body').first();
    const closed = $body.hasClass('show-entry-end');

    const $startP = $item.find('.service-item__shop-start p').last();
    const startSmall = cleanText($startP.find('small').text());
    const startFull = cleanText($startP.text());
    const pickup = parsePickupShop(startFull, startSmall);

    const $returnP = $item.find('.service-item__shop-return p').last();
    const returnSmall = cleanText($returnP.find('small').text());
    const returnLabel = cleanText($returnP.text().replace(returnSmall, '')) || cleanText($returnP.text());
    const returnCompanyNorm = normalizeCompanyName(returnLabel);
    const matchedLink =
      companyLinkMap.get(comparable(returnCompanyNorm)) ??
      shoplistLinks.find(l => comparable(normalizeCompanyName(l.company)).includes(comparable(returnCompanyNorm)) || comparable(returnCompanyNorm).includes(comparable(normalizeCompanyName(l.company))));

    const rawDate = cleanText($item.find('.service-item__date p').last().text());
    const parsedRange = dateRange(rawDate);
    if (!parsedRange) {
      warnings.push(`出発期間の解析に失敗しました: "${rawDate}" (${pickup.name})`);
      return;
    }
    const [start, end] = parsedRange;

    const rawCarFull = cleanText($item.find('.service-item__info__car-type p').last().text());
    if (!rawCarFull) return;
    const { carName, vehicleNumber } = splitCarAndNumber(rawCarFull);
    const normCar = normalizeVehicle(carName);

    const rawConditions = cleanText($item.find('.service-item__info__condition p').last().text());
    const attrs = attributes(carName, rawConditions);

    const reservationOffice = cleanText($item.find('.service-item__reserve-shop').text()) || null;
    const phone = cleanText($item.find('.service-item__reserve-tel').text()).normalize('NFKC') || null;
    pickup.phone = phone;

    // Deduplicate across duplicate lists or repeated items
    const dedupSig = `${pickup.company}|${pickup.name}|${returnLabel}|${start}|${end}|${rawCarFull}`;
    if (dedupKeys.has(dedupSig)) return;
    dedupKeys.add(dedupSig);

    const id = createHash('sha1').update(dedupSig).digest('hex').slice(0, 16);

    listings.push({
      id,
      provider: 'toyota',
      number: vehicleNumber,
      rawName: rawCarFull,
      vehicle: normCar.vehicle,
      series: normCar.series,
      label: normCar.label,
      body: normCar.body,
      luxury: normCar.luxury,
      pickup,
      returnLabel,
      returnCompany: matchedLink?.company ?? (returnCompanyNorm || null),
      returnSource: matchedLink?.url ?? null,
      returns: [],
      start,
      end,
      // Official rule: rental duration is up to 48 hours from departure date; exact latest return date is not guaranteed beyond company conditions unless specified
      returnBy: null,
      seats: attrs.seats,
      transmission: attrs.transmission,
      winter: attrs.winter,
      drivetrain: attrs.drivetrain,
      power: attrs.power,
      etc: attrs.etc,
      efficiency: attrs.efficiency,
      licenseYears: attrs.licenseYears,
      equipment: attrs.equipment,
      conditions: rawConditions || null,
      phone,
      reservationOffice,
      closed,
      source: OFFICIAL,
      firstSeen: fetchedAt,
      lastSeen: fetchedAt,
    });
  });

  return { listings, shoplistLinks, pricing, warnings };
}

export function parseShoplistHours($timeVals: ReturnType<cheerio.CheerioAPI>, $: cheerio.CheerioAPI): Hours[] {
  const hours: Hours[] = [];
  $timeVals.each((_, p) => {
    const spans = $(p)
      .find('span')
      .map((__, s) => cleanText($(s).text()).normalize('NFKC'))
      .get();
    const joined = spans.length >= 2 ? spans.join(' ') : cleanText($(p).text()).normalize('NFKC');
    // Example: "07/01-12/27 07:00-20:00" or "01/01-12/31 08:00-20:00"
    const m = /(\d{2})\/(\d{2})\s*[-〜～~]\s*(\d{2})\/(\d{2}).*?(\d{1,2}:\d{2})\s*[-〜～~]\s*(\d{1,2}:\d{2})/.exec(joined);
    if (m) {
      const open = clock(m[5]!);
      const close = clock(m[6]!);
      if (open !== null && close !== null) {
        hours.push({
          from: `${m[1]}-${m[2]}`,
          through: `${m[3]}-${m[4]}`,
          open,
          close,
        });
      }
      return;
    }
    // Single daily hours without date range: "08:00-20:00"
    const m2 = /(\d{1,2}:\d{2})\s*[-〜～~]\s*(\d{1,2}:\d{2})/.exec(joined);
    if (m2) {
      const open = clock(m2[1]!);
      const close = clock(m2[2]!);
      if (open !== null && close !== null) {
        hours.push({ from: '01-01', through: '12-31', open, close });
      }
    }
  });
  return hours;
}

export function parseToyotaShoplistHtml(html: string, company: string, sourceUrl: string): Shop[] {
  const $ = cheerio.load(html);
  const shops: Shop[] = [];
  const defaultPref = extractPrefectureFromText(company);

  $('li.shop').each((_, el) => {
    const $shop = $(el);
    const name = cleanText($shop.find('.shop__name .val').text());
    if (!name) return;
    const area = cleanText($shop.find('.shop__area .val').text());
    const address = cleanText($shop.find('.shop__address .val').text()) || null;
    const phone =
      cleanText($shop.find('.shop__tel-pc .val').text()).normalize('NFKC') ||
      cleanText($shop.find('.shop__tel-sp .val').text()).normalize('NFKC') ||
      null;
    const notes = cleanText($shop.find('.shop__note .val').text()) || null;
    const hours = parseShoplistHours($shop.find('.shop__time .vals .val'), $);

    const prefecture = extractPrefectureFromText(address ?? '') ?? defaultPref ?? extractPrefectureFromText(area);
    const cityMatch = /(?:都|道|府|県)?([^\s\d]+?[市区町村])/.exec(address ?? '');
    const city = cityMatch?.[1] ?? (area || null);
    const approximate = inferApproximatePoint({ name, prefecture, city, address });
    const id = `shop-${createHash('sha1').update(`${company}|${name}|${address ?? ''}`).digest('hex').slice(0, 12)}`;

    shops.push({
      id,
      company,
      name,
      prefecture,
      city,
      address,
      phone,
      point: null,
      approximate,
      hours,
      notes,
      source: sourceUrl,
    });
  });

  return shops;
}

export function attachReturnShops(
  listings: Listing[],
  shoplistByUrl: Map<string, Shop[]>,
  allKnownShops: Shop[],
): Listing[] {
  // Index known shops by comparable name+company to enrich pickup shop addresses/hours
  const shopIndex = new Map<string, Shop>();
  for (const s of allKnownShops) {
    shopIndex.set(comparable(s.name), s);
    shopIndex.set(comparable(`${normalizeCompanyName(s.company)}${s.name}`), s);
  }

  return listings.map(listing => {
    const knownPickup =
      shopIndex.get(comparable(`${normalizeCompanyName(listing.pickup.company)}${listing.pickup.name}`)) ??
      shopIndex.get(comparable(listing.pickup.name));
    const enrichedPickup: Shop = knownPickup
      ? {
          ...listing.pickup,
          address: listing.pickup.address ?? knownPickup.address,
          hours: listing.pickup.hours.length > 0 ? listing.pickup.hours : knownPickup.hours,
          point: listing.pickup.point ?? knownPickup.point,
          approximate: listing.pickup.approximate ?? knownPickup.approximate,
          notes: listing.pickup.notes ?? knownPickup.notes,
        }
      : listing.pickup;

    const returns = listing.returnSource ? (shoplistByUrl.get(listing.returnSource) ?? []) : [];
    // If no shoplist URL matched, check if returnLabel names a specific shop or prefecture
    const fallbackReturns =
      returns.length > 0
        ? returns
        : (() => {
            const pref = extractPrefectureFromText(listing.returnLabel);
            const approx = inferApproximatePoint({ name: listing.returnLabel, prefecture: pref });
            if (!approx) return [];
            return [
              {
                id: `ret-fallback-${listing.id}`,
                company: listing.returnCompany ?? listing.returnLabel,
                name: listing.returnLabel,
                prefecture: pref,
                city: null,
                address: null,
                phone: null,
                point: null,
                approximate: approx,
                hours: [],
                notes: '返却可能店舗の詳細は公式ページ・店舗にて確認が必要です。',
                source: listing.returnSource ?? OFFICIAL,
              } satisfies Shop,
            ];
          })();

    return {
      ...listing,
      pickup: enrichedPickup,
      returns: fallbackReturns,
    };
  });
}
