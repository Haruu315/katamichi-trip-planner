import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Car,
  Clock,
  Compass,
  LayoutGrid,
  List,
  LocateFixed,
  Map as MapIcon,
  RefreshCw,
  Repeat,
  Route,
  Scale,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  BookingState,
  Catalog,
  Criteria,
  Listing,
  Mode,
  Plan,
  SearchResponse,
  Sort,
} from '../core/models.js';
import { defaults, OFFICIAL } from '../core/models.js';
import { criteriaFromSearchParams, criteriaToSearchParams } from '../core/query.js';
import { searchTrips } from '../core/router.js';
import { active, jstTime, shortDay } from '../core/time.js';
import { models, seriesOptions } from '../core/vehicles.js';
import { FilterDialog } from './components/FilterDialog.js';
import { LocalDaytripView } from './components/LocalDaytripView.js';
import { PlaceInput } from './components/PlaceInput.js';
import { PlanCompareDialog } from './components/PlanCompareDialog.js';
import { SavedView } from './components/SavedView.js';
import { TripCard } from './components/TripCard.js';
import { TripDetailDialog } from './components/TripDetailDialog.js';
import { VehicleCard } from './components/VehicleCard.js';
import { VehicleDetailDialog } from './components/VehicleDetailDialog.js';
import { fetchCatalogData, IS_STATIC_DEMO, resolveAssetUrl } from './lib/client-api.js';
import {
  loadBookingMap,
  loadFavorites,
  loadSavedPlans,
  loadSavedSearches,
  saveBookingMap,
  saveFavorites,
  saveSavedPlans,
  saveSavedSearches,
  summarizeCriteriaLabel,
  type SavedPlan,
  type SavedSearch,
} from './lib/storage.js';

const LazyRouteMap = lazy(() =>
  import('./components/RouteMap.js').then(m => ({ default: m.RouteMap })),
);

const MODES: { id: Mode | 'saved'; label: string; icon: typeof Car }[] = [
  { id: 'cars', label: '車両から探す', icon: Car },
  { id: 'local-daytrip', label: 'カーシェア代わり', icon: Clock },
  { id: 'discover', label: '行き先を発見', icon: Compass },
  { id: 'return', label: '往復プラン', icon: Repeat },
  { id: 'tour', label: '周遊（最大5台）', icon: Route },
  { id: 'destination', label: '目的地を指定', icon: MapIcon },
  { id: 'saved', label: '保存済み', icon: Bookmark },
];

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [criteria, setCriteria] = useState<Criteria>(() =>
    criteriaFromSearchParams(new URLSearchParams(window.location.search)),
  );
  const [tab, setTab] = useState<Mode | 'saved'>(() => criteria.mode);

  const [compact, setCompact] = useState(false);
  const [showMobileMap, setShowMobileMap] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [detailListing, setDetailListing] = useState<Listing | null>(null);
  const [detailPlan, setDetailPlan] = useState<Plan | null>(null);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string>('');

  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>(() => loadSavedSearches());
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>(() => loadSavedPlans());
  const [bookingMap, setBookingMap] = useState<Record<string, BookingState>>(() => loadBookingMap());

  const loadCatalog = useCallback(async (force = false) => {
    try {
      if (force) setRefreshing(true);
      else setLoading(true);
      setFetchError(null);
      const data = await fetchCatalogData(force);
      setCatalog(data);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'データの読み込みに失敗しました');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog(false);
  }, [loadCatalog]);

  // Sync URL query string & browser back/forward navigation
  const syncUrl = useCallback((next: Criteria, push = true) => {
    const params = criteriaToSearchParams(next);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      if (push) window.history.pushState(null, '', nextUrl);
      else window.history.replaceState(null, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const next = criteriaFromSearchParams(new URLSearchParams(window.location.search));
      setCriteria(next);
      setTab(next.mode);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const updateCriteria = useCallback(
    (patch: Partial<Criteria>, switchMode?: Mode) => {
      setCriteria(prev => {
        const next: Criteria = {
          ...prev,
          ...patch,
          mode: switchMode ?? patch.mode ?? prev.mode,
        };
        if (next.mode === 'return') next.home = true;
        syncUrl(next, true);
        return next;
      });
      if (switchMode) setTab(switchMode);
      else if (patch.mode) setTab(patch.mode);
    },
    [syncUrl],
  );

  // Run instant search locally on the server-fetched catalog snapshot for zero-latency filtering & people recalculation
  const searchResult: SearchResponse | null = useMemo(() => {
    if (!catalog) return null;
    return searchTrips(catalog.listings, criteria, catalog.pricing);
  }, [catalog, criteria]);

  // Dynamic live-inventory quick chips (computed purely from currently open live listings)
  const liveModelChips = useMemo(() => {
    if (!catalog) return [];
    const counts = new Map<string, { id: string; label: string; count: number; luxury: boolean }>();
    for (const l of catalog.listings) {
      if (!active(l)) continue;
      const prev = counts.get(l.vehicle);
      if (prev) prev.count += 1;
      else counts.set(l.vehicle, { id: l.vehicle, label: l.label, count: 1, luxury: l.luxury });
    }
    return [...counts.values()]
      .sort((a, b) => (a.luxury !== b.luxury ? (a.luxury ? -1 : 1) : b.count - a.count))
      .slice(0, 8);
  }, [catalog]);

  const comparedPlans = useMemo(() => {
    if (!searchResult) return [];
    return compareIds
      .map(id => searchResult.plans.find(p => p.id === id))
      .filter((p): p is Plan => Boolean(p));
  }, [searchResult, compareIds]);

  const toggleComparePlan = (plan: Plan) => {
    setCompareIds(prev => {
      if (prev.includes(plan.id)) return prev.filter(id => id !== plan.id);
      if (prev.length >= 3) {
        setStatusMessage('比較できるプランは最大3件です。不要な候補を外してから追加してください。');
        return prev;
      }
      return [...prev, plan.id];
    });
  };

  const selectedPlan = useMemo(() => {
    if (!searchResult || searchResult.plans.length === 0) return null;
    return searchResult.plans.find(p => p.id === activePlanId) ?? searchResult.plans[0]!;
  }, [searchResult, activePlanId]);

  // Keep dynamic page title up-to-date (Accessibility WCAG 2.4.2)
  useEffect(() => {
    const label = MODES.find(m => m.id === tab)?.label ?? '検索';
    document.title = `${label}${criteria.origin ? `（${criteria.origin}発）` : ''} | みちのり — 格安乗り捨てレンタカー旅行検索`;
  }, [tab, criteria.origin]);

  // Geolocation (strictly opt-in via explicit button)
  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage('お使いのブラウザでは現在地取得に対応していません。');
      return;
    }
    setStatusMessage('現在地を取得しています...');
    navigator.geolocation.getCurrentPosition(
      pos => {
        updateCriteria({
          origin: '現在地',
          originLat: Number(pos.coords.latitude.toFixed(4)),
          originLon: Number(pos.coords.longitude.toFixed(4)),
        });
        setStatusMessage('現在地を出発地点に設定しました。');
      },
      () => {
        setStatusMessage('現在地の取得が許可されなかったか、取得できませんでした。駅名や都市名を入力してください。');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      saveFavorites(next);
      return next;
    });
  };

  const updateBooking = (listingId: string, nextState: BookingState) => {
    setBookingMap(prev => {
      const next = { ...prev, [listingId]: nextState };
      saveBookingMap(next);
      return next;
    });
  };

  const handleSaveSearch = () => {
    const item: SavedSearch = {
      id: `ss-${Date.now()}`,
      label: summarizeCriteriaLabel(criteria),
      criteria: { ...criteria },
      savedAt: new Date().toISOString(),
      seenListingIds: (catalog?.listings ?? []).filter(l => !l.closed).map(l => l.id),
    };
    setSavedSearches(prev => {
      const next = [item, ...prev].slice(0, 20);
      saveSavedSearches(next);
      return next;
    });
    setStatusMessage('現在の検索条件を保存しました。');
  };

  const handleSavePlan = (plan: Plan) => {
    const existing = savedPlans.find(p => p.plan.alternativeKey === plan.alternativeKey);
    if (existing) {
      setStatusMessage('この旅行プランはすでに保存済みです。');
      return;
    }
    const legStatus: Record<number, BookingState> = {};
    plan.legs.forEach((l, idx) => {
      if (l.mode === 'rental' && l.listing) {
        legStatus[idx] = bookingMap[l.listing.id] ?? 'unconfirmed';
      }
    });
    const cities = plan.legs
      .filter(l => l.mode === 'rental' || l.mode === 'transit')
      .map(l => l.to.name.replace(/店$/, ''));
    const item: SavedPlan = {
      id: `sp-${Date.now()}`,
      title: `${plan.legs[0]?.from.name.replace(/店$/, '') ?? '出発'} → ${cities.join(' → ')}`,
      savedAt: new Date().toISOString(),
      plan,
      criteria: { ...criteria },
      legStatus,
    };
    setSavedPlans(prev => {
      const next = [item, ...prev].slice(0, 20);
      saveSavedPlans(next);
      return next;
    });
    setStatusMessage('旅行プランを保存しました。「保存済み」タブで予約状況を管理できます。');
  };

  const shareCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatusMessage('検索条件の共有URLをコピーしました。');
    } catch {
      setStatusMessage('URLのコピーに失敗しました。アドレスバーから共有してください。');
    }
  };

  const handlePlanWithCar = (listing: Listing) => {
    updateCriteria(
      {
        selected: listing.id,
        origin: criteria.origin || listing.pickup.city || listing.pickup.prefecture || listing.pickup.name,
        mode: 'discover',
        home: false,
      },
      'discover',
    );
    setStatusMessage(`${listing.label}（${listing.pickup.name}）を使う旅行候補を表示しています。`);
  };

  const handleReSearchFromShop = (shopName: string) => {
    updateCriteria(
      {
        origin: shopName,
        selected: '',
        mode: 'discover',
      },
      'discover',
    );
    setStatusMessage(`${shopName} を新たな現在地点として残り経路を再検索しました。`);
  };

  const resetCriteria = () => {
    const next = { ...defaults, mode: criteria.mode };
    setCriteria(next);
    syncUrl(next, true);
    setStatusMessage('検索条件をリセットしました。');
  };

  // Active filter chips for clear visibility & individual removal
  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (criteria.origin) activeChips.push({ key: 'origin', label: `出発：${criteria.origin}`, clear: () => updateCriteria({ origin: '', originLat: null, originLon: null }) });
  if (criteria.returnTo) activeChips.push({ key: 'returnTo', label: `返却希望：${criteria.returnTo}`, clear: () => updateCriteria({ returnTo: '' }) });
  if (criteria.destination) activeChips.push({ key: 'dest', label: `目的地：${criteria.destination}`, clear: () => updateCriteria({ destination: '' }) });
  if (criteria.vehicle) {
    const vLabel =
      seriesOptions.find(([id]) => `series:${id}` === criteria.vehicle)?.[1] ??
      models.find(m => m.id === criteria.vehicle)?.label ??
      criteria.vehicle;
    activeChips.push({ key: 'vehicle', label: `車種：${vLabel}`, clear: () => updateCriteria({ vehicle: '' }) });
  }
  if (criteria.selected) activeChips.push({ key: 'selected', label: '特定の掲載車両を指定中', clear: () => updateCriteria({ selected: '' }) });
  if (criteria.body) activeChips.push({ key: 'body', label: `タイプ：${criteria.body}`, clear: () => updateCriteria({ body: '' }) });
  if (criteria.budget) activeChips.push({ key: 'budget', label: `予算 ${criteria.budget.toLocaleString()}円/人`, clear: () => updateCriteria({ budget: null }) });
  if (criteria.accessKm) activeChips.push({ key: 'accessKm', label: `店舗まで${criteria.accessKm}km以内`, clear: () => updateCriteria({ accessKm: null }) });
  if (criteria.winter) activeChips.push({ key: 'winter', label: '冬タイヤ必須', clear: () => updateCriteria({ winter: false }) });
  if (criteria.four) activeChips.push({ key: 'four', label: '4WD必須', clear: () => updateCriteria({ four: false }) });
  if (criteria.at) activeChips.push({ key: 'at', label: 'AT限定', clear: () => updateCriteria({ at: false }) });
  if (criteria.home) activeChips.push({ key: 'home', label: '帰宅必須', clear: () => updateCriteria({ home: false }) });
  if (criteria.via) activeChips.push({ key: 'via', label: `経由：${criteria.via}`, clear: () => updateCriteria({ via: '' }) });
  if (criteria.avoid) activeChips.push({ key: 'avoid', label: `除外：${criteria.avoid}`, clear: () => updateCriteria({ avoid: '' }) });
  if (criteria.from || criteria.until) activeChips.push({ key: 'dates', label: `期間：${criteria.from || '指定なし'}〜${criteria.until || '指定なし'}`, clear: () => updateCriteria({ from: '', until: '' }) });

  const detailedFilterCount = [
    criteria.body,
    criteria.power,
    criteria.seats,
    criteria.at,
    criteria.winter,
    criteria.four,
    criteria.accessKm,
    criteria.returnTo,
    criteria.via,
    criteria.avoid,
    criteria.budget,
    criteria.licenseYears !== null,
    criteria.sightseeing > 0,
    criteria.hotel,
    criteria.food,
  ].filter(Boolean).length;

  const isTripTab = tab !== 'cars' && tab !== 'saved' && tab !== 'local-daytrip';

  return (
    <>
      <a href="#main-content" className="skip-link visually-hidden">
        メインコンテンツへスキップ
      </a>

      <div className="unofficial-bar">
        <div className="unofficial-bar__inner">
          <span>
            独立した非公式の旅行検索ツールです（トヨタレンタカー公式サービスではありません／予約・決済は仲介しません）
          </span>
          <span>
            データ出典：
            <a href={OFFICIAL} target="_blank" rel="noopener noreferrer">
              トヨタレンタカー「片道GO!」公式ページ
            </a>
          </span>
        </div>
      </div>

      <header className="site-header">
        <div className="site-header__inner">
          <a
            href={import.meta.env.BASE_URL}
            className="brand"
            onClick={e => {
              e.preventDefault();
              setTab('cars');
              resetCriteria();
            }}
          >
            <img src={resolveAssetUrl('/mark.svg')} alt="" width={30} height={30} className="brand__logo" />
            <div>
              <span className="brand__title">みちのり</span>
              <span className="brand__sub">格安乗り捨てレンタカーから旅行先と帰り道を発見</span>
            </div>
          </a>

          <div className="header-actions">
            {catalog && (
              <span className={`status-pill${!IS_STATIC_DEMO && catalog.state !== 'ready' ? ' status-pill--stale' : ''}`}>
                <span className="status-dot" aria-hidden="true" />
                <span className="num">
                  {IS_STATIC_DEMO
                    ? `サンプルデータ（受付中 ${searchResult?.activeListings ?? 0}台）`
                    : `${catalog.state === 'ready' ? '更新' : '前回取得'} ${jstTime(Date.parse(catalog.fetchedAt))}（受付中 ${searchResult?.activeListings ?? 0}台）`}
                </span>
              </span>
            )}
            {!IS_STATIC_DEMO && (
              <button
                type="button"
                className="btn btn--sm"
                disabled={refreshing}
                onClick={() => loadCatalog(true)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {refreshing ? '更新中...' : '最新取得'}
              </button>
            )}
            <button type="button" className="btn btn--sm" onClick={shareCurrentUrl}>
              <Share2 size={14} aria-hidden="true" />
              共有URL
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="main-shell">
        <h1 className="visually-hidden">みちのり — 格安乗り捨てレンタカー旅行検索</h1>

        {/* Mode Navigation */}
        <nav aria-label="検索モード" className="mode-nav" role="tablist">
          {MODES.map(m => {
            const Icon = m.icon;
            const badge = m.id === 'saved' ? favorites.length + savedPlans.length : null;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                className="mode-tab"
                aria-selected={tab === m.id}
                onClick={() => {
                  setTab(m.id);
                  if (m.id !== 'saved') {
                    updateCriteria({ mode: m.id, home: m.id === 'return' ? true : criteria.home }, m.id);
                  }
                }}
              >
                <Icon size={15} aria-hidden="true" />
                {m.label}
                {badge !== null && badge > 0 && <span className="num">({badge})</span>}
              </button>
            );
          })}
        </nav>

        {IS_STATIC_DEMO && (
          <div className="notice-banner" role="note">
            <span>
              <strong>静的デモ版：</strong>
              公開リポジトリの合成フィクスチャ（架空の店舗・サンプル車両）で動作しており、実在の在庫ではありません。経路探索・場所サジェスト・観光スポット計算はすべてブラウザ内で実行しています。
            </span>
          </div>
        )}

        {/* Live status region */}
        <div aria-live="polite" className="visually-hidden">
          {statusMessage}
        </div>
        {statusMessage && (
          <div className="notice-banner" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{statusMessage}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setStatusMessage('')} aria-label="メッセージを閉じる">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {catalog?.error && (
          <div className="notice-banner notice-banner--warn" role="alert">
            <span>{catalog.error}（期限切れ車両は検索結果から自動で除外されます）</span>
          </div>
        )}
        {fetchError && (
          <div className="notice-banner notice-banner--danger" role="alert">
            <span>データ読み込みエラー：{fetchError}</span>
          </div>
        )}

        {/* Search Panel (immediately usable above the fold) */}
        {tab !== 'saved' && (
          <search>
            <form
              className="search-panel"
              onSubmit={e => {
                e.preventDefault();
              }}
            >
              <div className="search-grid">
                {/* Origin with autocomplete & opt-in geolocation */}
                <div className="field">
                  <label className="field__label" htmlFor="q-origin">
                    <span>出発地点（駅・都市・都道府県・店舗）</span>
                  </label>
                  <PlaceInput
                    id="q-origin"
                    name="origin"
                    value={criteria.origin}
                    placeholder="例：東京駅、仙台、京都、未指定も可"
                    onChange={v => updateCriteria({ origin: v, originLat: null, originLon: null })}
                    trailing={
                      <button
                        type="button"
                        className="btn btn--icon"
                        title="現在地を使う（許可時のみ）"
                        aria-label="現在地を出発地点に設定"
                        onClick={useCurrentLocation}
                      >
                        <LocateFixed size={17} aria-hidden="true" />
                      </button>
                    }
                  />
                </div>

                {/* Vehicle / Series OR Destination (in destination mode) */}
                {tab === 'destination' ? (
                  <div className="field">
                    <label className="field__label" htmlFor="q-dest">目的地（駅・都市・都道府県）</label>
                    <PlaceInput
                      id="q-dest"
                      name="destination"
                      value={criteria.destination}
                      placeholder="例：青森、京都、静岡、福岡"
                      onChange={v => updateCriteria({ destination: v })}
                    />
                  </div>
                ) : (
                  <div className="field">
                    <label className="field__label" htmlFor="q-vehicle">希望車種・シリーズ</label>
                    <select
                      id="q-vehicle"
                      name="vehicle"
                      className="select"
                      value={criteria.vehicle}
                      onChange={e => updateCriteria({ vehicle: e.target.value, selected: '' })}
                    >
                      <option value="">すべての車種</option>
                      <optgroup label="シリーズで探す">
                        {seriesOptions.map(([id, label]) => (
                          <option key={`series:${id}`} value={`series:${id}`}>{label}</option>
                        ))}
                      </optgroup>
                      <optgroup label="個別車種で探す">
                        {models.map(m => (
                          <option key={m.id} value={m.id}>{m.label}（{m.body}）</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                {/* Departure date (optional = flexible) */}
                <div className="field">
                  <label className="field__label" htmlFor="q-from">出発可能日（空欄＝柔軟）</label>
                  <input
                    id="q-from"
                    name="from"
                    type="date"
                    className="input num"
                    value={criteria.from}
                    onChange={e => updateCriteria({ from: e.target.value })}
                  />
                </div>

                {/* People */}
                <div className="field">
                  <label className="field__label" htmlFor="q-people">人数</label>
                  <select
                    id="q-people"
                    name="people"
                    className="select"
                    value={criteria.people}
                    onChange={e => updateCriteria({ people: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                      <option key={n} value={n}>{n}名</option>
                    ))}
                  </select>
                </div>

                {/* Max days or Budget */}
                <div className="field">
                  <label className="field__label" htmlFor="q-days">最大旅行日数 / 予算</label>
                  <div className="input-row">
                    <select
                      id="q-days"
                      aria-label="最大旅行日数"
                      className="select"
                      value={criteria.days}
                      onChange={e => updateCriteria({ days: Number(e.target.value) })}
                    >
                      {[1, 2, 3, 4, 5, 7].map(d => (
                        <option key={d} value={d}>最大{d}日</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label="1人あたり予算上限（円）"
                      className="input num"
                      step={1000}
                      min={1000}
                      placeholder="予算/人"
                      value={criteria.budget ?? ''}
                      onChange={e => updateCriteria({ budget: e.target.value ? Number(e.target.value) : null })}
                    />
                  </div>
                </div>

                {/* Submit / Search button */}
                <div>
                  <button
                    type="submit"
                    className="btn btn--primary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      if (tab === 'cars' && (criteria.home || criteria.destination)) {
                        updateCriteria({}, criteria.destination ? 'destination' : 'return');
                      }
                    }}
                  >
                    <Search size={16} aria-hidden="true" />
                    検索
                  </button>
                </div>
              </div>

              <div className="search-secondary">
                <div className="quick-toggles">
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked={criteria.home}
                      onChange={e => updateCriteria({ home: e.target.checked })}
                    />
                    帰宅必須
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked={criteria.publicTransit}
                      onChange={e => updateCriteria({ publicTransit: e.target.checked })}
                    />
                    バス・鉄道併用OK
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked={criteria.winter}
                      onChange={e => updateCriteria({ winter: e.target.checked })}
                    />
                    冬タイヤ
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked={criteria.four}
                      onChange={e => updateCriteria({ four: e.target.checked })}
                    />
                    4WD
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn--sm" onClick={() => setFilterOpen(true)}>
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    詳細条件{detailedFilterCount > 0 ? `（${detailedFilterCount}）` : ''}
                  </button>
                  <button type="button" className="btn btn--sm" onClick={handleSaveSearch}>
                    <Bookmark size={14} aria-hidden="true" />
                    条件を保存
                  </button>
                  {activeChips.length > 0 && (
                    <button type="button" className="btn btn--sm btn--ghost" onClick={resetCriteria}>
                      一括リセット
                    </button>
                  )}
                </div>
              </div>
            </form>
          </search>
        )}

        {/* Active condition chips */}
        {tab !== 'saved' && activeChips.length > 0 && (
          <div className="active-chips" aria-label="選択中の検索条件">
            {activeChips.map(ch => (
              <span key={ch.key} className="chip">
                {ch.label}
                <button type="button" onClick={ch.clear} aria-label={`${ch.label}を解除`}>
                  <X size={13} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Main View Switch */}
        {loading && !catalog ? (
          <div className="empty-box" role="status">
            <h2>掲載車両を読み込んでいます...</h2>
            <p style={{ margin: 0, color: 'var(--ink-2)' }}>
              サーバーキャッシュから最新の「片道GO!」掲載車両と返却可能店舗を取得しています。
            </p>
          </div>
        ) : tab === 'saved' ? (
          <SavedView
            favorites={favorites}
            listings={catalog?.listings ?? []}
            photos={catalog?.photos ?? {}}
            pricing={catalog?.pricing ?? null}
            savedSearches={savedSearches}
            savedPlans={savedPlans}
            bookingMap={bookingMap}
            onToggleFavorite={toggleFavorite}
            onOpenListing={setDetailListing}
            onPlanWithCar={handlePlanWithCar}
            onApplySearch={c => {
              setCriteria(c);
              setTab(c.mode);
              syncUrl(c, true);
            }}
            onDeleteSearch={id => {
              setSavedSearches(prev => {
                const next = prev.filter(x => x.id !== id);
                saveSavedSearches(next);
                return next;
              });
            }}
            onOpenPlan={setDetailPlan}
            onDeletePlan={id => {
              setSavedPlans(prev => {
                const next = prev.filter(x => x.id !== id);
                saveSavedPlans(next);
                return next;
              });
            }}
            onUpdatePlanLegStatus={(planId, legIndex, st) => {
              setSavedPlans(prev => {
                const next = prev.map(p =>
                  p.id === planId ? { ...p, legStatus: { ...p.legStatus, [legIndex]: st } } : p,
                );
                saveSavedPlans(next);
                return next;
              });
            }}
          />
        ) : !searchResult ? null : (
          <>
            {/* Results toolbar */}
            <div className="results-toolbar">
              <div className="results-count num">
                {tab === 'cars' ? (
                  <>
                    受付中の掲載車両 <strong>{searchResult.listings.length}</strong> 台
                    <span style={{ marginLeft: 8, fontSize: '0.75rem' }}>
                      （全掲載 {searchResult.totalListings}件中、受付終了・期限切れは自動除外）
                    </span>
                  </>
                ) : tab === 'local-daytrip' ? (
                  <>
                    近場返却・カーシェア代わり候補 <strong>{searchResult.localDeals.length}</strong> 台
                    <span style={{ marginLeft: 8, fontSize: '0.75rem' }}>
                      （受取も返却も生活圏内・距離料金0円）
                    </span>
                  </>
                ) : (
                  <>
                    成立する旅行プラン候補 <strong>{searchResult.plans.length}</strong> 件
                    {searchResult.truncated && (
                      <span style={{ marginLeft: 8, fontSize: '0.75rem', color: 'var(--warn)' }}>
                        ※候補上限により一部枝刈り済み
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="toolbar-controls">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem' }}>
                  <span>並べ替え</span>
                  <select
                    className="select"
                    style={{ minHeight: 36, padding: '4px 8px', width: 'auto', fontSize: '0.8125rem' }}
                    value={criteria.sort}
                    onChange={e => updateCriteria({ sort: e.target.value as Sort })}
                  >
                    <option value="recommended">おすすめ順</option>
                    <option value="cheap">安い順（1人あたり）</option>
                    <option value="access">出発地から近い順</option>
                    <option value="time">移動時間が短い順</option>
                    <option value="new">新着順</option>
                  </select>
                </label>

                {tab === 'cars' ? (
                  <div className="segmented" role="group" aria-label="表示切替">
                    <button type="button" aria-pressed={!compact} onClick={() => setCompact(false)}>
                      <LayoutGrid size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} aria-hidden="true" />
                      写真一覧
                    </button>
                    <button type="button" aria-pressed={compact} onClick={() => setCompact(true)}>
                      <List size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} aria-hidden="true" />
                      コンパクト
                    </button>
                  </div>
                ) : isTripTab ? (
                  <button
                    type="button"
                    className="btn btn--sm mobile-only-btn"
                    onClick={() => setShowMobileMap(v => !v)}
                  >
                    <MapIcon size={14} aria-hidden="true" />
                    {showMobileMap ? '地図を隠す' : '地図を表示'}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Warnings from search engine (only show route-search warnings on trip tabs) */}
            {isTripTab &&
              searchResult.warnings.map(w => (
                <div key={w} className="notice-banner notice-banner--warn">
                  <span>{w}</span>
                </div>
              ))}

            {/* Cars tab */}
            {tab === 'cars' && (
              <>
                {liveModelChips.length > 0 && (
                  <div className="live-chips-bar" aria-label="今すぐ受付中の車種クイック絞り込み">
                    <span className="live-chips-bar__label">受付中の車種：</span>
                    {liveModelChips.map(mc => {
                      const activeChip = criteria.vehicle === mc.id;
                      return (
                        <button
                          key={mc.id}
                          type="button"
                          className={`btn btn--sm${activeChip ? ' btn--primary' : ''}`}
                          onClick={() => updateCriteria({ vehicle: activeChip ? '' : mc.id, selected: '' })}
                        >
                          {mc.label}
                          <span className="num" style={{ opacity: 0.78 }}>({mc.count})</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchResult.listings.length === 0 ? (
                  <div className="empty-box">
                    <h2>現在、条件に一致する「受付中」の車両は 0 台です</h2>
                    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: '0 0 12px' }}>
                      {searchResult.closedMatches.length > 0
                        ? `公式サイトでは直近で該当車種が ${searchResult.closedMatches.length} 台掲載されていましたが、現在はすべて「受付終了（満車）」となっています。人気車種のため、条件を保存しておくと次回の新着掲載をすぐ確認できます。`
                        : '条件を自動で変更せず、そのまま表示しています。以下の緩和案や他エリアの受付中車両を確認できます。'}
                    </p>

                    {searchResult.nationwideMatches.length > 0 && (
                      <div style={{ marginBottom: 16 }}>
                        <h3 style={{ fontSize: '0.95rem', margin: '0 0 8px' }}>
                          全国で現在「受付中」の該当車種（{searchResult.nationwideMatches.length}台・出発地からは距離あり）
                        </h3>
                        <div className="vehicle-grid">
                          {searchResult.nationwideMatches.map(l => (
                            <VehicleCard
                              key={l.id}
                              listing={l}
                              photos={catalog?.photos ?? {}}
                              pricing={catalog?.pricing ?? null}
                              originPoint={searchResult.originPlace?.point ?? null}
                              isFavorite={favorites.includes(l.id)}
                              compact={false}
                              priority={false}
                              onToggleFavorite={toggleFavorite}
                              onOpenDetail={setDetailListing}
                              onPlanWithCar={handlePlanWithCar}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResult.closedMatches.length > 0 && (
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                          <h3 style={{ fontSize: '0.95rem', margin: 0 }}>
                            直近の公式掲載（受付終了・出現場所の参考）
                          </h3>
                          <button type="button" className="btn btn--sm btn--primary" onClick={handleSaveSearch}>
                            <Bookmark size={14} aria-hidden="true" />
                            この車種の条件を保存（新着チェック用）
                          </button>
                        </div>
                        <div style={{ display: 'grid', gap: 8 }}>
                          {searchResult.closedMatches.map(l => (
                            <div
                              key={l.id}
                              style={{
                                border: '1px solid var(--line)',
                                borderRadius: 8,
                                padding: '10px 12px',
                                background: 'var(--surface-subtle)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 10,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div>
                                <span className="badge-kind badge-kind--estimate" style={{ marginLeft: 0, marginRight: 6 }}>
                                  受付終了（参考）
                                </span>
                                <strong>{l.label}</strong>
                                <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginLeft: 8 }}>
                                  {l.rawName}
                                </span>
                                <div style={{ fontSize: '0.8125rem', color: 'var(--ink-2)', marginTop: 3 }}>
                                  {l.pickup.prefecture ?? ''} {l.pickup.name} → {l.returnLabel}
                                </div>
                              </div>
                              <div className="num" style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
                                出発期間 {shortDay(l.start)}〜{shortDay(l.end)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResult.similarAvailable.length > 0 && (
                      <div style={{ marginBottom: 16 }}>
                        <h3 style={{ fontSize: '0.95rem', margin: '0 0 8px' }}>
                          今すぐ借りられる同クラス・上位車種（受付中 {searchResult.similarAvailable.length}台）
                        </h3>
                        <div className="vehicle-grid">
                          {searchResult.similarAvailable.map(l => (
                            <VehicleCard
                              key={l.id}
                              listing={l}
                              photos={catalog?.photos ?? {}}
                              pricing={catalog?.pricing ?? null}
                              originPoint={searchResult.originPlace?.point ?? null}
                              isFavorite={favorites.includes(l.id)}
                              compact={false}
                              priority={false}
                              onToggleFavorite={toggleFavorite}
                              onOpenDetail={setDetailListing}
                              onPlanWithCar={handlePlanWithCar}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="relax-list">
                      {searchResult.suggestions.map(s => (
                        <div key={s.label} className="relax-item">
                          <div>
                            <strong>{s.label}</strong>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{s.reason}</div>
                          </div>
                          <button type="button" className="btn btn--sm btn--primary" onClick={() => updateCriteria(s.patch)}>
                            この条件を試す
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : compact ? (
                  <div className="vehicle-list">
                    {searchResult.listings.map((l, idx) => (
                      <VehicleCard
                        key={l.id}
                        listing={l}
                        photos={catalog?.photos ?? {}}
                        pricing={catalog?.pricing ?? null}
                        originPoint={searchResult.originPlace?.point ?? null}
                        isFavorite={favorites.includes(l.id)}
                        compact={true}
                        priority={idx < 4}
                        onToggleFavorite={toggleFavorite}
                        onOpenDetail={setDetailListing}
                        onPlanWithCar={handlePlanWithCar}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="vehicle-grid">
                    {searchResult.listings.map((l, idx) => (
                      <VehicleCard
                        key={l.id}
                        listing={l}
                        photos={catalog?.photos ?? {}}
                        pricing={catalog?.pricing ?? null}
                        originPoint={searchResult.originPlace?.point ?? null}
                        isFavorite={favorites.includes(l.id)}
                        compact={false}
                        priority={idx < 4}
                        onToggleFavorite={toggleFavorite}
                        onOpenDetail={setDetailListing}
                        onPlanWithCar={handlePlanWithCar}
                      />
                    ))}
                  </div>
                )}

                {/* Show instant discovered trip preview strip below vehicle grid if trips exist */}
                {searchResult.plans.length > 0 && (
                  <section style={{ marginTop: 28 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                      <h2 style={{ fontSize: '1.05rem', margin: 0 }}>
                        今の掲載車両から成立する旅行プラン（上位 {Math.min(3, searchResult.plans.length)} 件）
                      </h2>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => updateCriteria({}, 'discover')}
                      >
                        すべての旅行プランを見る（{searchResult.plans.length}件）
                      </button>
                    </div>
                    <div className="trip-list">
                      {searchResult.plans.slice(0, 3).map(p => (
                        <TripCard
                          key={p.id}
                          plan={p}
                          criteria={criteria}
                          photos={catalog?.photos ?? {}}
                          selected={false}
                          saved={savedPlans.some(sp => sp.plan.alternativeKey === p.alternativeKey)}
                          onSelect={pl => setActivePlanId(pl.id)}
                          onOpenDetail={setDetailPlan}
                          onSavePlan={handleSavePlan}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Local Daytrip / Car-share replacement tab */}
            {tab === 'local-daytrip' && (
              <LocalDaytripView
                deals={searchResult.localDeals}
                criteria={criteria}
                photos={catalog?.photos ?? {}}
                originPlace={searchResult.originPlace}
                returnPlace={searchResult.returnPlace}
                suggestions={searchResult.suggestions}
                onCriteriaChange={patch => updateCriteria(patch)}
                onOpenListing={setDetailListing}
              />
            )}

            {/* Trip planning tabs (discover / return / tour / destination) */}
            {isTripTab && (
              <>
                {searchResult.plans.length === 0 ? (
                  <div className="empty-box">
                    <h2>現在の条件で成立する旅行経路が見つかりませんでした</h2>
                    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: '0 0 10px' }}>
                      {searchResult.closedMatches.length > 0
                        ? `希望車種は直近で ${searchResult.closedMatches.length} 台掲載されていましたが、現在はすべて「受付終了（満車）」のため経路を組めません。`
                        : '日付・貸渡時間（最大48時間）・店舗間移動距離・乗車定員・帰宅条件を満たす組み合わせが0件でした。条件は勝手に変更していません。'}
                    </p>

                    {searchResult.closedMatches.length > 0 && (
                      <div style={{ marginBottom: 14, display: 'grid', gap: 6 }}>
                        <strong style={{ fontSize: '0.85rem' }}>直近で掲載されていた受付終了車両（出現実績の参考）：</strong>
                        {searchResult.closedMatches.map(l => (
                          <div key={l.id} style={{ fontSize: '0.8125rem', color: 'var(--ink-2)', padding: '6px 10px', background: 'var(--surface-subtle)', borderRadius: 6 }}>
                            <span className="badge-kind badge-kind--estimate" style={{ marginLeft: 0, marginRight: 6 }}>受付終了</span>
                            {l.label}：{l.pickup.name} → {l.returnLabel}（{shortDay(l.start)}〜{shortDay(l.end)}）
                          </div>
                        ))}
                      </div>
                    )}

                    {searchResult.similarAvailable.length > 0 && (
                      <div style={{ marginBottom: 14 }}>
                        <strong style={{ fontSize: '0.85rem', display: 'block', marginBottom: 6 }}>
                          今すぐ乗れる同クラス・上位車種で探す：
                        </strong>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {searchResult.similarAvailable.slice(0, 4).map(l => (
                            <button
                              key={l.id}
                              type="button"
                              className="btn btn--sm"
                              onClick={() => handlePlanWithCar(l)}
                            >
                              {l.label}（{l.pickup.name} → {l.returnCompany?.replace(/[(（]株[)）]|株式会社|トヨタレンタリース/g, '').trim() || l.returnLabel}）で探す
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="relax-list">
                      {searchResult.suggestions.map(s => (
                        <div key={s.label} className="relax-item">
                          <div>
                            <strong>{s.label}</strong>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{s.reason}</div>
                          </div>
                          <button type="button" className="btn btn--sm btn--primary" onClick={() => updateCriteria(s.patch)}>
                            この条件を試す
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="trip-workspace trip-workspace--with-map">
                    <div className="trip-list">
                      {searchResult.plans.map(plan => (
                        <TripCard
                          key={plan.id}
                          plan={plan}
                          criteria={criteria}
                          photos={catalog?.photos ?? {}}
                          selected={selectedPlan?.id === plan.id}
                          saved={savedPlans.some(sp => sp.plan.alternativeKey === plan.alternativeKey)}
                          compared={compareIds.includes(plan.id)}
                          onSelect={p => setActivePlanId(p.id)}
                          onOpenDetail={setDetailPlan}
                          onSavePlan={handleSavePlan}
                          onToggleCompare={toggleComparePlan}
                        />
                      ))}
                    </div>
                    <div style={{ display: showMobileMap ? 'block' : undefined }} className={showMobileMap ? '' : 'desktop-map-only'}>
                      <Suspense fallback={<div className="map-sticky"><div className="map-box" style={{ display: 'grid', placeItems: 'center' }}>地図を読み込み中...</div></div>}>
                        <LazyRouteMap
                          plan={selectedPlan}
                          originPoint={searchResult.originPlace?.point ?? null}
                        />
                      </Suspense>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div>
            <strong>みちのり</strong> — 格安乗り捨てレンタカー旅行検索（独立・非公式サービス）
            <div style={{ marginTop: 4 }}>
              公式掲載情報（トヨタレンタカー「片道GO!」）をもとに旅行経路を探索します。掲載情報はリアルタイムの空車を保証せず、実際の予約は各店舗への直接電話が必要です。
            </div>
          </div>
          <div>
            車両写真は Wikimedia Commons の CC ライセンス画像を代表画像として利用（実車とは異なる場合があります）。
          </div>
        </div>
      </footer>

      {/* Native <dialog> Modals */}
      <FilterDialog
        open={filterOpen}
        criteria={criteria}
        onChange={patch => updateCriteria(patch)}
        onReset={resetCriteria}
        onClose={() => setFilterOpen(false)}
      />

      <VehicleDetailDialog
        listing={detailListing}
        photos={catalog?.photos ?? {}}
        pricing={catalog?.pricing ?? null}
        originName={criteria.origin}
        people={criteria.people}
        bookingState={detailListing ? (bookingMap[detailListing.id] ?? 'unconfirmed') : 'unconfirmed'}
        onBookingChange={updateBooking}
        onPlanWithCar={handlePlanWithCar}
        onClose={() => setDetailListing(null)}
      />

      {comparedPlans.length > 0 && isTripTab && (
        <div className="compare-bar" role="region" aria-label="比較トレイ">
          <div className="compare-bar__inner">
            <span className="num" style={{ fontSize: '0.875rem', fontWeight: 700 }}>
              <Scale size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
              比較中：{comparedPlans.length} / 3 件
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn--sm" onClick={() => setCompareIds([])}>
                クリア
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setCompareOpen(true)}>
                横並びで比較する
              </button>
            </div>
          </div>
        </div>
      )}

      <PlanCompareDialog
        open={compareOpen}
        plans={comparedPlans}
        criteria={criteria}
        onRemove={id => setCompareIds(prev => prev.filter(x => x !== id))}
        onOpenDetail={setDetailPlan}
        onClose={() => setCompareOpen(false)}
      />

      <TripDetailDialog
        plan={detailPlan}
        criteria={criteria}
        photos={catalog?.photos ?? {}}
        originPoint={searchResult?.originPlace?.point ?? null}
        bookingMap={bookingMap}
        saved={!!detailPlan && savedPlans.some(sp => sp.plan.alternativeKey === detailPlan.alternativeKey)}
        onBookingChange={updateBooking}
        onCriteriaChange={patch => updateCriteria(patch)}
        onSavePlan={handleSavePlan}
        onReSearchFromShop={handleReSearchFromShop}
        onClose={() => setDetailPlan(null)}
      />
    </>
  );
}
