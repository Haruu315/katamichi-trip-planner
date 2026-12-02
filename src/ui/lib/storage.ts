import type { BookingState, Criteria, Listing, Plan } from '../../core/models.js';

export type SavedSearch = {
  id: string;
  label: string;
  criteria: Criteria;
  savedAt: string;
  seenListingIds: string[];
};

export type SavedPlan = {
  id: string;
  title: string;
  savedAt: string;
  plan: Plan;
  criteria: Criteria;
  legStatus: Record<number, BookingState>;
};

const KEYS = {
  favorites: 'michinori:favorites:v1',
  searches: 'michinori:searches:v1',
  plans: 'michinori:plans:v1',
  legStatus: 'michinori:booking:v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function loadFavorites(): string[] {
  return readJson<string[]>(KEYS.favorites, []);
}

export function saveFavorites(ids: string[]) {
  writeJson(KEYS.favorites, ids);
}

export function loadSavedSearches(): SavedSearch[] {
  return readJson<SavedSearch[]>(KEYS.searches, []);
}

export function saveSavedSearches(items: SavedSearch[]) {
  writeJson(KEYS.searches, items);
}

export function loadSavedPlans(): SavedPlan[] {
  return readJson<SavedPlan[]>(KEYS.plans, []);
}

export function saveSavedPlans(items: SavedPlan[]) {
  writeJson(KEYS.plans, items);
}

export function loadBookingMap(): Record<string, BookingState> {
  return readJson<Record<string, BookingState>>(KEYS.legStatus, {});
}

export function saveBookingMap(map: Record<string, BookingState>) {
  writeJson(KEYS.legStatus, map);
}

export function isPlanFullyBooked(plan: Plan, legStatus: Record<number, BookingState>): boolean {
  const rentalIndexes = plan.legs
    .map((l, idx) => (l.mode === 'rental' ? idx : -1))
    .filter(idx => idx >= 0);
  if (rentalIndexes.length === 0) return false;
  return rentalIndexes.every(idx => legStatus[idx] === 'booked');
}

export const BOOKING_LABELS: Record<BookingState, string> = {
  unconfirmed: '未確認',
  inquired: '問い合わせ済み',
  booked: '予約済み',
  unavailable: '予約不可',
  closed: '掲載終了',
  replan: '再計画が必要',
};

export function summarizeCriteriaLabel(c: Criteria): string {
  const parts: string[] = [];
  if (c.origin) parts.push(`${c.origin}発`);
  if (c.destination) parts.push(`${c.destination}行き`);
  if (c.vehicle) parts.push(c.vehicle.replace(/^series:/, 'シリーズ:'));
  if (c.budget) parts.push(`予算${c.budget.toLocaleString()}円/人`);
  if (c.home) parts.push('帰宅必須');
  if (parts.length === 0) parts.push(`モード:${c.mode} (${c.people}名・${c.days}日間)`);
  return parts.join(' / ');
}

export function countNewMatches(saved: SavedSearch, activeListings: Listing[]): number {
  const seen = new Set(saved.seenListingIds);
  return activeListings.filter(l => !seen.has(l.id)).length;
}
