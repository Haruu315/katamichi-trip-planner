export type Point = [lat: number, lon: number];
export type Place = { id: string; name: string; subtitle: string; kind: 'station' | 'city' | 'prefecture' | 'shop' | 'location'; point: Point | null; };
export type Hours = { from: string; through: string; open: number; close: number };
export type Shop = {
  id: string; company: string; name: string; prefecture: string | null; city: string | null;
  address: string | null; phone: string | null; point: Point | null; approximate: Point | null;
  hours: Hours[]; notes: string | null; source: string | null;
};
export type Listing = {
  id: string; provider: 'toyota'; number: string | null; rawName: string; vehicle: string; series: string; label: string;
  body: string | null; luxury: boolean; pickup: Shop; returnLabel: string; returnCompany: string | null;
  returnSource: string | null; returns: Shop[]; start: string; end: string; returnBy: string | null;
  seats: number | null; transmission: 'AT' | 'MT' | null; winter: boolean | null;
  drivetrain: '2WD' | '4WD' | null; power: 'HEV' | 'gasoline' | 'EV' | null;
  etc: boolean | null; efficiency: number | null; licenseYears: number | null;
  equipment: string[]; conditions: string | null; phone: string | null; reservationOffice: string | null;
  closed: boolean; source: string; firstSeen: string; lastSeen: string;
};
export type Pricing = {
  tiers: { hours: number; yen: number }[]; maxHours: number; waiverDaily: number; oneWayIncluded: boolean; source: string;
};
export type Photo = { url: string; source: string; license: string; licenseUrl: string; author: string; takenFor: string; kind: 'exterior'|'interior'|'rear'|'cargo'; obtained: string; modification: string; };
export type Snapshot = { fetchedAt: string; listings: Listing[]; warnings: string[]; pricing: Pricing | null };
export type Catalog = Snapshot & { state: 'ready' | 'stale' | 'unavailable'; error: string | null; photos: Record<string, Photo[]>; now: string; };
export type Mode = 'cars' | 'discover' | 'return' | 'tour' | 'destination' | 'local-daytrip';
export type RoadPolicy = 'express' | 'mixed' | 'local';
export type Sort = 'recommended' | 'cheap' | 'access' | 'time' | 'new';
export type BookingState = 'unconfirmed' | 'inquired' | 'booked' | 'unavailable' | 'closed' | 'replan';
export type Criteria = {
  mode: Mode; origin: string; destination: string; returnTo: string; via: string; avoid: string;
  from: string; until: string; days: number; people: number; vehicle: string; selected: string; budget: number | null;
  accessKm: number | null; maxAccessMinutes: number | null; seats: number | null; body: string;
  at: boolean; winter: boolean; four: boolean; power: string; minEfficiency: number | null; licenseYears: number | null;
  drivers: number; maxDrive: number; cars: number; rest: number; sightseeing: number; overnight: boolean;
  home: boolean; publicTransit: boolean; road: RoadPolicy; sort: Sort;
  fuelPrice: number; kmPerL: number | null; toll: number | null; waiver: boolean; noc: number | null; etc: number | null;
  options: number | null; parking: number | null; food: number | null; hotel: number | null; activities: number | null;
  accessFare: number | null; accessMinutes: number | null; transferMinutes: number | null; returnMinutes: number | null;
  transitFrom: string; transitDepart: string; transitArrive: string; transitFare: number | null;
  originLat?: number | null; originLon?: number | null;
  freeDriveKm?: number | null; localReturnMaxKm?: number | null;
};
export const defaults: Criteria = {
  mode: 'cars', origin: '', destination: '', returnTo: '', via: '', avoid: '', from: '', until: '', days: 2, people: 1, vehicle: '', selected: '',
  budget: null, accessKm: null, maxAccessMinutes: null, seats: null, body: '', at: false, winter: false, four: false, power: '',
  minEfficiency: null, licenseYears: null, drivers: 1, maxDrive: 10, cars: 5, rest: 20, sightseeing: 0, overnight: true,
  home: false, publicTransit: true, road: 'express', sort: 'recommended', fuelPrice: 175, kmPerL: null, toll: null, waiver: true,
  noc: null, etc: null, options: null, parking: null, food: null, hotel: null, activities: null,
  accessFare: null, accessMinutes: null, transferMinutes: null, returnMinutes: null,
  transitFrom: '', transitDepart: '', transitArrive: '', transitFare: null,
  originLat: null, originLon: null,
  freeDriveKm: 200, localReturnMaxKm: 100,
};
export type Cost = { label: string; yen: number | null; kind: 'official' | 'estimate' | 'input' | 'unknown' };
export type Road = { km: number; minutes: number; source: 'osrm' | 'estimate' | 'input'; geometry?: Point[] };
export type Leg = {
  mode: 'rental' | 'walk' | 'transfer' | 'transit'; from: Shop | Place; to: Shop | Place; start: number; end: number;
  road: Road | null; listing: Listing | null; costs: Cost[]; checks: string[]; rest: number; sightseeing: number;
};
export type ReturnOption = {
  kind: 'rental' | 'multi-rental' | 'night-bus-ref' | 'rail-ref' | 'user-transit';
  label: string;
  summary: string;
  estimatedYen: number | null;
  costKind: 'official' | 'estimate' | 'input' | 'unknown';
  durationMinutes: number | null;
  bookingNote: string;
  externalUrl?: string;
  planId?: string;
};
export type Plan = {
  id: string; legs: Leg[]; start: number; end: number; minutes: number; drive: number; access: number; rentalCount: number;
  costs: Cost[]; total: number | null; perPerson: number | null; known: number; checks: string[]; budgetRemaining: number | null;
  returned: boolean; alternativeKey: string;
  reasons: string[];
  returnOptions?: ReturnOption[];
  truncated?: boolean;
};
export type RelaxationSuggestion = {
  label: string;
  patch: Partial<Criteria>;
  reason: string;
};
export type SightseeingSpot = {
  id: string;
  name: string;
  prefecture: string;
  city: string;
  category: 'starry' | 'coast' | 'highland' | 'mountain' | 'lake' | 'onsen' | 'viewpoint' | 'shrine' | 'michinoeki' | 'free' | 'gourmet';
  categoryLabel: string;
  point: Point;
  description: string;
  stayMinutes: number;
  cautions: string[];
  winterCaution: boolean;
  feeNote: string;
};
export type CarShareComparison = {
  hoursTier: 24 | 48;
  driveKm: number;
  katamichiCosts: Cost[];
  katamichiTotal: number;
  katamichiPerPerson: number;
  carShareRefTotal: number;
  carShareRefPerPerson: number;
  normalRentalRefTotal: number;
  savingsVsCarShare: number;
  note: string;
};
export type LocalDaytripDeal = {
  id: string;
  listing: Listing;
  returnShop: Shop;
  closestReturnToPickup: Shop;
  nearbyReturnShops: Shop[];
  returnCities: string[];
  nearbyReturnCount: number;
  pickupFromOriginKm: number | null;
  returnToOriginKm: number | null;
  pickupToReturnKm: number;
  proximityTier: 'very-close' | 'close' | 'suburban';
  comparison: CarShareComparison;
  reachableSpots: SightseeingSpot[];
  checks: string[];
};
export type SearchResponse = {
  listings: Listing[];
  plans: Plan[];
  localDeals: LocalDaytripDeal[];
  closedMatches: Listing[];
  nationwideMatches: Listing[];
  similarAvailable: Listing[];
  totalListings: number;
  activeListings: number;
  truncated: boolean;
  suggestions: RelaxationSuggestion[];
  originPlace: Place | null;
  destinationPlace: Place | null;
  returnPlace: Place | null;
  warnings: string[];
};
export const OFFICIAL = 'https://cp.toyota.jp/rentacar/';
export const prefectures = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
