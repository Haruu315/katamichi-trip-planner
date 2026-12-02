import { Trash2 } from 'lucide-react';
import type { BookingState, Criteria, Listing, Photo, Plan, Pricing } from '../../core/models.js';
import { jstTime } from '../../core/time.js';
import {
  BOOKING_LABELS,
  countNewMatches,
  isPlanFullyBooked,
  type SavedPlan,
  type SavedSearch,
} from '../lib/storage.js';
import { VehicleCard } from './VehicleCard.js';

type Props = {
  favorites: string[];
  listings: Listing[];
  photos: Record<string, Photo[]>;
  pricing: Pricing | null;
  savedSearches: SavedSearch[];
  savedPlans: SavedPlan[];
  bookingMap: Record<string, BookingState>;
  onToggleFavorite: (id: string) => void;
  onOpenListing: (listing: Listing) => void;
  onPlanWithCar: (listing: Listing) => void;
  onApplySearch: (criteria: Criteria) => void;
  onDeleteSearch: (id: string) => void;
  onOpenPlan: (plan: Plan) => void;
  onDeletePlan: (id: string) => void;
  onUpdatePlanLegStatus: (planId: string, legIndex: number, status: BookingState) => void;
};

export function SavedView({
  favorites,
  listings,
  photos,
  pricing,
  savedSearches,
  savedPlans,
  onToggleFavorite,
  onOpenListing,
  onPlanWithCar,
  onApplySearch,
  onDeleteSearch,
  onOpenPlan,
  onDeletePlan,
  onUpdatePlanLegStatus,
}: Props) {
  const favListings = listings.filter(l => favorites.includes(l.id));
  const activeListings = listings.filter(l => !l.closed);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section>
        <h2 style={{ fontSize: '1.05rem', margin: '0 0 10px' }}>保存した旅行プラン（{savedPlans.length}件）</h2>
        {savedPlans.length === 0 ? (
          <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: 0 }}>
            まだ保存された旅行プランはありません。検索結果の「プラン保存」から記録すると、区間ごとの電話予約状況を管理できます。
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {savedPlans.map(sp => {
              const allBooked = isPlanFullyBooked(sp.plan, sp.legStatus);
              return (
                <article key={sp.id} className="trip-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: '1rem' }}>{sp.title}</strong>
                      <span
                        className={`badge-kind ${allBooked ? 'badge-kind--official' : 'badge-kind--estimate'}`}
                      >
                        {allBooked ? '予約確保済み（全区間完了）' : '予約未完了（確認中）'}
                      </span>
                      <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                        保存日時：{jstTime(Date.parse(sp.savedAt))} ／ 1人あたり目安 {sp.plan.perPerson?.toLocaleString() ?? '要確認'}円
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--sm btn--primary" onClick={() => onOpenPlan(sp.plan)}>
                        詳細を開く
                      </button>
                      <button type="button" className="btn btn--sm" onClick={() => onApplySearch(sp.criteria)}>
                        条件で再検索
                      </button>
                      <button type="button" className="btn btn--sm btn--ghost" onClick={() => onDeletePlan(sp.id)} aria-label="プランを削除">
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    {sp.plan.legs.map((leg, idx) =>
                      leg.mode === 'rental' && leg.listing ? (
                        <div
                          key={`${sp.id}-l-${idx}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 10px',
                            background: 'var(--bg)',
                            borderRadius: 6,
                            fontSize: '0.8125rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>
                            区間{idx + 1}：{leg.listing.label}（{leg.from.name} → {leg.to.name}）
                          </span>
                          <select
                            className="select"
                            aria-label={`区間${idx + 1}の予約状況`}
                            style={{ width: 'auto', minHeight: 34, padding: '2px 8px', fontSize: '0.8125rem' }}
                            value={sp.legStatus[idx] ?? 'unconfirmed'}
                            onChange={e => onUpdatePlanLegStatus(sp.id, idx, e.target.value as BookingState)}
                          >
                            {(Object.entries(BOOKING_LABELS) as [BookingState, string][]).map(([k, v]) => (
                              <option key={k} value={k}>{v}</option>
                            ))}
                          </select>
                        </div>
                      ) : null,
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: '1.05rem', margin: '0 0 10px' }}>保存済み検索条件・新着チェック（{savedSearches.length}件）</h2>
        {savedSearches.length === 0 ? (
          <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: 0 }}>
            検索バーの「条件を保存」を押すと、次回訪問時に新着車両の増減を確認できます。
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {savedSearches.map(s => {
              const newCnt = countNewMatches(s, activeListings);
              return (
                <div key={s.id} className="relax-item" style={{ background: 'var(--surface)' }}>
                  <div>
                    <strong>{s.label}</strong>
                    {newCnt > 0 && (
                      <span className="badge-kind badge-kind--official">前回以降の新着掲載 +{newCnt}台</span>
                    )}
                    <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
                      保存：{jstTime(Date.parse(s.savedAt))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn--sm btn--primary" onClick={() => onApplySearch(s.criteria)}>
                      この条件で検索
                    </button>
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => onDeleteSearch(s.id)} aria-label="検索条件を削除">
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: '1.05rem', margin: '0 0 10px' }}>お気に入り車両（{favListings.length}台）</h2>
        {favListings.length === 0 ? (
          <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: 0 }}>
            車両カードのハートアイコンから気になる車両を保存できます。
          </p>
        ) : (
          <div className="vehicle-grid">
            {favListings.map(l => (
              <VehicleCard
                key={l.id}
                listing={l}
                photos={photos}
                pricing={pricing}
                originPoint={null}
                isFavorite={true}
                compact={false}
                priority={false}
                onToggleFavorite={onToggleFavorite}
                onOpenDetail={onOpenListing}
                onPlanWithCar={onPlanWithCar}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
