import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Compass, ExternalLink, MapPin, RotateCcw, X } from 'lucide-react';
import type { BookingState, Criteria, Photo, Plan, Point } from '../../core/models.js';
import { googleMapsDrivingUrl, googleMapsTransitUrl, shopPoint } from '../../core/geo.js';
import { compareRoadPolicies, draPlaUrl } from '../../core/pricing.js';
import { findSpotsAlongRoute } from '../../core/spots.js';
import { jstTime } from '../../core/time.js';
import { fallbackSilhouetteFor, primaryPhotoFor } from '../lib/photos.js';
import { BookingHelper } from './BookingHelper.js';

const LazyRouteMap = lazy(() => import('./RouteMap.js').then(m => ({ default: m.RouteMap })));

type Props = {
  plan: Plan | null;
  criteria: Criteria;
  photos: Record<string, Photo[]>;
  originPoint: Point | null;
  bookingMap: Record<string, BookingState>;
  saved: boolean;
  onBookingChange: (listingId: string, next: BookingState) => void;
  onCriteriaChange: (patch: Partial<Criteria>) => void;
  onSavePlan: (plan: Plan) => void;
  onReSearchFromShop: (shopName: string) => void;
  onClose: () => void;
};

export function TripDetailDialog({
  plan,
  criteria,
  photos,
  originPoint,
  bookingMap,
  saved,
  onBookingChange,
  onCriteriaChange,
  onSavePlan,
  onReSearchFromShop,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [selectedSpotIds, setSelectedSpotIds] = useState<string[]>([]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (plan && !dialog.open) {
      setSelectedSpotIds([]);
      dialog.showModal();
    } else if (!plan && dialog.open) {
      dialog.close();
    }
  }, [plan]);

  const routePoints = useMemo(() => {
    if (!plan) return [];
    const pts: Point[] = [];
    for (const l of plan.legs) {
      const a = shopPoint(l.from);
      const b = shopPoint(l.to);
      if (a) pts.push(a);
      if (b) pts.push(b);
    }
    return pts;
  }, [plan]);

  const spotDetours = useMemo(() => {
    if (routePoints.length < 2) return [];
    return findSpotsAlongRoute(routePoints, criteria.road, criteria.fuelPrice, criteria.kmPerL ?? 16, 75);
  }, [routePoints, criteria.road, criteria.fuelPrice, criteria.kmPerL]);

  if (!plan) return <dialog ref={ref} onClose={onClose} />;

  const selectedDetours = spotDetours.filter(d => selectedSpotIds.includes(d.spot.id));
  const extraKm = selectedDetours.reduce((s, d) => s + d.extraKm, 0);
  const extraMinutes = selectedDetours.reduce((s, d) => s + d.totalVisitMinutes, 0);
  const extraFuelYen = selectedDetours.reduce((s, d) => s + d.extraFuelYen, 0);

  const totalRoadKm = plan.legs
    .filter(l => l.mode === 'rental')
    .reduce((s, l) => s + (l.road?.km ?? 0), 0);
  const firstRental = plan.legs.find(l => l.listing)?.listing ?? null;
  const roadComparison = totalRoadKm > 0 ? compareRoadPolicies(totalRoadKm, firstRental, criteria) : [];

  const adjustedTotal = (plan.total ?? 0) + extraFuelYen;
  const adjustedPerPerson = Math.ceil(adjustedTotal / Math.max(1, criteria.people));

  const maxSeatLimit = Math.min(
    ...plan.legs
      .map(l => l.listing?.seats)
      .filter((s): s is number => typeof s === 'number' && s > 0),
    10,
  );

  const toggleSpot = (id: string) => {
    setSelectedSpotIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="trip-detail-title"
      onClose={onClose}
      style={{ maxWidth: 'min(980px, calc(100vw - 24px))' }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog__head">
        <div>
          <h1 id="trip-detail-title" className="dialog__title">
            旅行プラン詳細・費用・予約管理
          </h1>
          <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
            {jstTime(plan.start)} 〜 {jstTime(plan.end)} / 1人あたり目安 {adjustedPerPerson.toLocaleString()}円（総額 {adjustedTotal.toLocaleString()}円・{criteria.people}名）
          </div>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="閉じる">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog__body">
        {/* Map */}
        <Suspense fallback={<div className="map-sticky"><div className="map-box" style={{ height: 280, display: 'grid', placeItems: 'center' }}>地図を読み込み中...</div></div>}>
          <LazyRouteMap
            plan={plan}
            originPoint={originPoint}
            spots={selectedDetours.map(d => d.spot)}
            height={280}
          />
        </Suspense>

        {/* Quick live people / road switcher */}
        <div className="detail-section">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
            <div className="field" style={{ width: 130 }}>
              <label className="field__label" htmlFor="td-people">人数（即座に再計算）</label>
              <select
                id="td-people"
                className="select"
                value={criteria.people}
                onChange={e => onCriteriaChange({ people: Number(e.target.value) })}
              >
                {Array.from({ length: Math.min(8, maxSeatLimit) }, (_, i) => i + 1).map(n => (
                  <option key={n} value={n}>{n}名</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ width: 170 }}>
              <label className="field__label" htmlFor="td-fuel">ガソリン単価（円/L）</label>
              <input
                id="td-fuel"
                type="number"
                className="input"
                value={criteria.fuelPrice}
                onChange={e => onCriteriaChange({ fuelPrice: Number(e.target.value) || 175 })}
              />
            </div>
            <div className="field" style={{ width: 170 }}>
              <label className="field__label" htmlFor="td-kmpl">想定実燃費（km/L）</label>
              <input
                id="td-kmpl"
                type="number"
                step={0.5}
                className="input"
                placeholder="車種別自動"
                value={criteria.kmPerL ?? ''}
                onChange={e => onCriteriaChange({ kmPerL: e.target.value ? Number(e.target.value) : null })}
              />
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)', paddingBottom: 10 }}>
              ※乗車定員の上限（{maxSeatLimit < 10 ? `${maxSeatLimit}名` : '店舗確認'}）を超える人数は選択できません。
            </div>
          </div>
        </div>

        {/* Chronological timeline + per-leg booking helper + mid-trip re-search */}
        <div className="detail-section">
          <h2>時系列の旅程・区間別予約</h2>
          <ol className="timeline">
            {plan.legs.map((leg, idx) => {
              const media = leg.listing ? primaryPhotoFor(leg.listing, photos) : null;
              return (
                <li key={`${plan.id}-dleg-${idx}`} className={`timeline-item${leg.mode === 'rental' ? ' timeline-item--rental' : ''}`}>
                  <div className={`timeline-item__top${media ? ' timeline-item__top--photo' : ''}`}>
                    {media && leg.listing && (
                      <img
                        src={media.url}
                        alt={media.alt}
                        width={280}
                        height={175}
                        className="timeline-item__photo"
                        onError={e => {
                          e.currentTarget.src = fallbackSilhouetteFor(leg.listing!.body);
                        }}
                      />
                    )}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong>
                          区間{idx + 1}：{leg.from.name} → {leg.to.name}
                        </strong>
                        <span className="num" style={{ fontSize: '0.8125rem', color: 'var(--ink-2)' }}>
                          {jstTime(leg.start)} 〜 {jstTime(leg.end)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--ink-2)', marginTop: 4 }}>
                        {leg.mode === 'rental' && leg.listing
                          ? `車両：${leg.listing.label}（${leg.listing.rawName}）`
                          : leg.mode === 'transit'
                            ? '公共交通機関（参考目安・実便は要確認）'
                            : '店舗間移動'}
                        {leg.road && ` ／ 距離目安 約${Math.round(leg.road.km)}km・移動約${Math.floor(leg.road.minutes / 60)}時間${leg.road.minutes % 60}分`}
                        {leg.rest > 0 && ` ／ 休憩目安 ${leg.rest}分`}
                        {leg.sightseeing > 0 && ` ／ 観光確保 ${leg.sightseeing}分`}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        <a
                          href={leg.mode === 'rental' ? googleMapsDrivingUrl(leg.from.name, leg.to.name) : googleMapsTransitUrl(leg.from.name, leg.to.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--sm"
                        >
                          <MapPin size={13} aria-hidden="true" />
                          Google Mapsで実経路を確認
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => {
                            onReSearchFromShop(leg.to.name);
                            onClose();
                          }}
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          この到着地から残り経路を再検索
                        </button>
                      </div>
                    </div>
                  </div>

                  {leg.checks.length > 0 && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '0.75rem', color: 'var(--warn)' }}>
                      {leg.checks.map(c => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}

                  {leg.mode === 'rental' && leg.listing && (
                    <div style={{ marginTop: 10 }}>
                      <BookingHelper
                        listing={leg.listing}
                        departTime={leg.start}
                        returnTime={leg.end}
                        returnShopName={leg.to.name}
                        people={criteria.people}
                        status={bookingMap[leg.listing.id] ?? 'unconfirmed'}
                        onStatusChange={next => onBookingChange(leg.listing!.id, next)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Road policy comparison */}
        {roadComparison.length > 0 && (
          <div className="detail-section">
            <h2>高速道路の利用方針比較（時間と費用のトレードオフ）</h2>
            <table className="cost-table">
              <thead>
                <tr>
                  <th scope="col" style={{ textAlign: 'left' }}>方針</th>
                  <th scope="col">走行時間目安</th>
                  <th scope="col">高速代概算</th>
                  <th scope="col">燃料代概算</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {roadComparison.map(row => (
                  <tr key={row.policy} style={{ background: criteria.road === row.policy ? 'var(--accent-soft)' : undefined }}>
                    <td>
                      <strong>{row.label}</strong>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-2)' }}>{row.deltaNote}</div>
                    </td>
                    <td className="num">{Math.floor(row.minutes / 60)}時間{row.minutes % 60}分</td>
                    <td className="num">{row.tollYen.toLocaleString()}円</td>
                    <td className="num">{row.fuelYen.toLocaleString()}円</td>
                    <td>
                      <button
                        type="button"
                        className={`btn btn--sm${criteria.road === row.policy ? ' btn--primary' : ''}`}
                        onClick={() => onCriteriaChange({ road: row.policy })}
                      >
                        {criteria.road === row.policy ? '選択中' : 'この方針に切替'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)', marginTop: 6 }}>
              正確なETC料金・休日割引は{' '}
              <a href={draPlaUrl()} target="_blank" rel="noopener noreferrer">
                NEXCO ドラぷら料金検索
              </a>{' '}
              で確認し、詳細条件の高速料金欄に手入力できます。
            </div>
          </div>
        )}

        {/* Flexible Return Options */}
        {plan.returnOptions && plan.returnOptions.length > 0 && (
          <div className="detail-section">
            <h2>帰宅手段の候補比較</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {plan.returnOptions.map((opt, idx) => (
                <div
                  key={`${opt.kind}-${idx}`}
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong>{opt.label}</strong>
                    <span className={`badge-kind badge-kind--${opt.costKind}`}>
                      {opt.costKind === 'official' ? '公式掲載' : opt.costKind === 'input' ? '手入力' : '参考目安'}
                    </span>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--ink-2)' }}>{opt.summary}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>{opt.bookingNote}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="num" style={{ fontWeight: 700 }}>
                      {opt.estimatedYen !== null ? `約${opt.estimatedYen.toLocaleString()}円` : '運賃要確認'}
                    </div>
                    {opt.durationMinutes && (
                      <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                        目安 {Math.floor(opt.durationMinutes / 60)}時間{opt.durationMinutes % 60}分
                      </div>
                    )}
                    {opt.externalUrl && (
                      <a href={opt.externalUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem' }}>
                        実便を検索 ↗
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sightseeing spots along route */}
        {spotDetours.length > 0 && (
          <div className="detail-section">
            <h2>
              <Compass size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
              ルート周辺の立ち寄り候補（追加距離・時間・燃料費を計算）
            </h2>
            {selectedDetours.length > 0 && (
              <div className="notice-banner notice-banner--warn" style={{ marginBottom: 10 }}>
                選択中の立ち寄り（{selectedDetours.length}件）：追加距離 +{Math.round(extraKm)}km ／ 追加所要 +{extraMinutes}分（滞在込） ／ 追加燃料費目安 +{extraFuelYen.toLocaleString()}円（返却期限48時間以内に収まるか確認してください）
              </div>
            )}
            <div style={{ display: 'grid', gap: 8 }}>
              {spotDetours.map(d => {
                const on = selectedSpotIds.includes(d.spot.id);
                return (
                  <label
                    key={d.spot.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
                      background: on ? 'var(--accent-soft)' : 'var(--bg)',
                      borderRadius: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggleSpot(d.spot.id)}
                        style={{ marginTop: 3, accentColor: 'var(--accent)' }}
                      />
                      <div>
                        <strong>{d.spot.name}</strong>{' '}
                        <span style={{ fontSize: '0.72rem', color: 'var(--ink-2)' }}>（{d.spot.categoryLabel}・{d.spot.prefecture}）</span>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>{d.spot.description}</div>
                        <div style={{ fontSize: '0.72rem', color: d.spot.winterCaution ? 'var(--warn)' : 'var(--ink-3)', marginTop: 2 }}>
                          注意：{d.spot.cautions.join(' ／ ')}（{d.spot.feeNote}）
                        </div>
                      </div>
                    </div>
                    <div className="num" style={{ textAlign: 'right', fontSize: '0.75rem', flexShrink: 0 }}>
                      <div>+{Math.round(d.extraKm)}km</div>
                      <div>+{d.totalVisitMinutes}分</div>
                      <div>+{d.extraFuelYen.toLocaleString()}円</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Full Cost Breakdown */}
        <div className="detail-section">
          <h2>費用の内訳（確定・概算・手入力の区分）</h2>
          <table className="cost-table">
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: 'left' }}>項目</th>
                <th scope="col">金額</th>
              </tr>
            </thead>
            <tbody>
              {plan.costs.map((c, idx) => (
                <tr key={`${c.label}-${idx}`}>
                  <td>
                    {c.label}
                    <span className={`badge-kind badge-kind--${c.kind}`}>
                      {c.kind === 'official' ? '公式確定' : c.kind === 'estimate' ? '概算' : c.kind === 'input' ? '入力値' : '不明'}
                    </span>
                  </td>
                  <td>{c.yen !== null ? `${c.yen.toLocaleString()}円` : '要確認'}</td>
                </tr>
              ))}
              {extraFuelYen > 0 && (
                <tr>
                  <td>
                    観光立ち寄りによる追加燃料費
                    <span className="badge-kind badge-kind--estimate">概算</span>
                  </td>
                  <td>{extraFuelYen.toLocaleString()}円</td>
                </tr>
              )}
              <tr style={{ fontWeight: 700, fontSize: '1rem' }}>
                <td>グループ総額目安（{criteria.people}名）</td>
                <td>{adjustedTotal.toLocaleString()}円</td>
              </tr>
              <tr style={{ fontWeight: 700, color: 'var(--accent)' }}>
                <td>1人あたり目安</td>
                <td>{adjustedPerPerson.toLocaleString()}円 / 人</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="dialog__foot">
        <button type="button" className="btn" onClick={() => onSavePlan(plan)}>
          <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          {saved ? '保存済み' : 'この旅行プランを保存'}
        </button>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
