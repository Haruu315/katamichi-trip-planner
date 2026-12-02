import { z } from 'zod';
import { defaults, type Criteria } from './models.js';
import { validDate } from './time.js';

const optionalNum = (min: number, max: number) =>
  z.preprocess(
    v => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(min).max(max).nullable(),
  );

const numWithDefault = (def: number, min: number, max: number) =>
  z.preprocess(
    v => (v === '' || v === null || v === undefined ? def : Number(v)),
    z.number().min(min).max(max).catch(def),
  );

const boolWithDefault = (def: boolean) =>
  z.preprocess(
    v => {
      if (typeof v === 'boolean') return v;
      if (v === '1' || v === 'true') return true;
      if (v === '0' || v === 'false') return false;
      return def;
    },
    z.boolean(),
  );

const str = (max = 80) =>
  z.preprocess(v => (typeof v === 'string' ? v.trim().slice(0, max) : ''), z.string());

const dateStr = z.preprocess(
  v => (typeof v === 'string' && validDate(v.trim()) ? v.trim() : ''),
  z.string(),
);

export const CriteriaSchema = z.object({
  mode: z.enum(['cars', 'discover', 'return', 'tour', 'destination', 'local-daytrip']).catch(defaults.mode),
  origin: str(80),
  destination: str(80),
  returnTo: str(80),
  via: str(80),
  avoid: str(80),
  from: dateStr,
  until: dateStr,
  days: numWithDefault(defaults.days, 1, 14),
  people: numWithDefault(defaults.people, 1, 10),
  vehicle: str(60),
  selected: str(40),
  budget: optionalNum(500, 500000),
  accessKm: optionalNum(1, 500),
  maxAccessMinutes: optionalNum(10, 300),
  seats: optionalNum(1, 10),
  body: str(30),
  at: boolWithDefault(defaults.at),
  winter: boolWithDefault(defaults.winter),
  four: boolWithDefault(defaults.four),
  power: z.enum(['', 'HEV', 'gasoline', 'EV']).catch(''),
  minEfficiency: optionalNum(5, 40),
  licenseYears: optionalNum(0, 70),
  drivers: numWithDefault(defaults.drivers, 1, 10),
  maxDrive: numWithDefault(defaults.maxDrive, 1, 24),
  cars: numWithDefault(defaults.cars, 1, 5),
  rest: numWithDefault(defaults.rest, 0, 120),
  sightseeing: numWithDefault(defaults.sightseeing, 0, 600),
  overnight: boolWithDefault(defaults.overnight),
  home: boolWithDefault(defaults.home),
  publicTransit: boolWithDefault(defaults.publicTransit),
  road: z.enum(['express', 'mixed', 'local']).catch(defaults.road),
  sort: z.enum(['recommended', 'cheap', 'access', 'time', 'new']).catch(defaults.sort),
  fuelPrice: numWithDefault(defaults.fuelPrice, 80, 400),
  kmPerL: optionalNum(4, 50),
  toll: optionalNum(0, 200000),
  waiver: boolWithDefault(defaults.waiver),
  noc: optionalNum(0, 50000),
  etc: optionalNum(0, 5000),
  options: optionalNum(0, 100000),
  parking: optionalNum(0, 100000),
  food: optionalNum(0, 200000),
  hotel: optionalNum(0, 500000),
  activities: optionalNum(0, 200000),
  accessFare: optionalNum(0, 100000),
  accessMinutes: optionalNum(0, 300),
  transferMinutes: optionalNum(0, 300),
  returnMinutes: optionalNum(0, 600),
  transitFrom: str(80),
  transitDepart: str(10),
  transitArrive: str(10),
  transitFare: optionalNum(0, 200000),
  originLat: optionalNum(-90, 90).optional(),
  originLon: optionalNum(-180, 180).optional(),
  freeDriveKm: optionalNum(20, 1200).optional(),
  localReturnMaxKm: optionalNum(5, 150).optional(),
});

export function parseCriteria(input: unknown): Criteria {
  const parsed = CriteriaSchema.safeParse(input ?? {});
  if (!parsed.success) return { ...defaults };
  return { ...defaults, ...parsed.data };
}

export function criteriaFromSearchParams(params: URLSearchParams): Criteria {
  const obj: Record<string, string> = {};
  params.forEach((value, key) => {
    obj[key] = value;
  });
  return parseCriteria(obj);
}

export function criteriaToSearchParams(criteria: Criteria): URLSearchParams {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(criteria)) {
    const def = (defaults as Record<string, unknown>)[k];
    if (v === def || v === '' || v === null || v === undefined) continue;
    if (typeof v === 'boolean') params.set(k, v ? '1' : '0');
    else params.set(k, String(v));
  }
  return params;
}
