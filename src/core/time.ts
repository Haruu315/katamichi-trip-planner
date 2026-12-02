import type { Hours, Listing } from './models.js';

export const minute = 60_000;
export const day = 24 * 60 * minute;
const jst = 9 * 60 * minute;
export const isoDay = (time: number = Date.now()) => new Date(time + jst).toISOString().slice(0, 10);
export const dayStart = (date: string) => Date.parse(date + 'T00:00:00+09:00');
export const plusDays = (date: string, days: number) => isoDay(dayStart(date) + days * day);
export function validDate(value: string): boolean {
  return /^20\d{2}-\d{2}-\d{2}$/.test(value) && Number.isFinite(dayStart(value)) && isoDay(dayStart(value)) === value;
}
export function clock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const h = Number(match[1]), m = Number(match[2]);
  return (h < 24 && m < 60) || (h === 24 && m === 0) ? h * 60 + m : null;
}
export function dateRange(value: string): [string, string] | null {
  const chunks = value.normalize('NFKC').split(/[〜～~]/);
  if (chunks.length !== 2) return null;
  const parts = chunks.map(n => /^\s*(?:(\d{4})年\s*)?(\d{1,2})月\s*(\d{1,2})日\s*(?:[（(][月火水木金土日祝][）)])?\s*$/.exec(n));
  const [a, b] = parts;
  if (!a?.[1] || !b) return null;
  const year = Number(a[1]);
  const nextYear = Number(b[1] ?? year + Number(Number(b[2]) < Number(a[2])));
  const format = (y: number, m: string | undefined, d: string | undefined) => `${y}-${m?.padStart(2,'0')}-${d?.padStart(2,'0')}`;
  const start = format(year, a[2], a[3]), end = format(nextYear, b[2], b[3]);
  return validDate(start) && validDate(end) && start <= end ? [start, end] : null;
}
export function active(listing: Listing, today = isoDay()): boolean {
  return !listing.closed && listing.end >= today;
}
export function hoursOn(schedule: Hours[], date: string): [number, number][] {
  const md = date.slice(5);
  return schedule.filter(({from, through}) => from <= through
    ? from <= md && md <= through : md >= from || md <= through)
    .map(({open, close}) => [dayStart(date) + open * minute, dayStart(date) + close * minute]);
}
export const shortDay = (date: string) => date.slice(5).replace(/^0/, '').replace('-0', '/').replace('-', '/');
export const jstTime = (time: number) => new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
}).format(time);
