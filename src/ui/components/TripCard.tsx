import { ArrowRight, Bookmark, Bus, Car, Footprints, Scale } from 'lucide-react';
import type { Criteria, Photo, Plan } from '../../core/models.js';
import { jstTime } from '../../core/time.js';
import { fallbackSilhouetteFor, primaryPhotoFor } from '../lib/photos.js';

function cityShort(place: { name: string; city?: string | null; prefecture?: string | null }): string {
  if ('city' in place && place.city) return place.city.replace(/[市区町村]$/, '');
  if ('prefecture' in place && place.prefecture) return place.prefecture.replace(/[都道府県]$/, '');
  return place.name.replace(/駅$|店$/, '');
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}時間${m > 0 ? `${m}分` : ''}` : `${m}分`;
}

type Props = {
  plan: Plan;
  criteria: Criteria;
  photos: Record<string, Photo[]>;
  selected: boolean;
  saved: boolean;
  compared?: boolean;
  onSelect: (plan: Plan) => void;
  onOpenDetail: (plan: Plan) => void;
  onSavePlan: (plan: Plan) => void;
  onToggleCompare?: (plan: Plan) => void;
};

export function TripCard({ plan, criteria, photos, selected, saved, compared = false, onSelect, onOpenDetail, onSavePlan, onToggleCompare }: Props) {
  const mainLegs = plan.legs.filter(l => l.mode === 'rental' || l.mode === 'transit');
  const routeNodes: string[] = [];
  if (mainLegs.length > 0) {
    routeNodes.push(cityShort(mainLegs[0]!.from));
    for (const l of mainLegs) {
      const next = cityShort(l.to);
      if (routeNodes[routeNodes.length - 1] !== next) routeNodes.push(next);
    }
  }
  const routeTitle = routeNodes.join(' → ') || '旅行プラン';
  const daysSpan = Math.max(1, Math.ceil(plan.minutes / (24 * 60)));

  return (
    <article
      className={`trip-card${selected ? ' trip-card--selected' : ''}`}
      onClick={() => onSelect(plan)}
    >
      <div className="trip-card__header">
        <div className="trip-card__headline">
          <h2 className="trip-card__route-title">{routeTitle}</h2>
          <div className="trip-card__sub num">
            <span>{jstTime(plan.start)}発 → {jstTime(plan.end)}着</span>
            <span>計{daysSpan}日間（運転目安 {formatDuration(plan.drive)}）</span>
            <span>レンタカー{plan.rentalCount}区間</span>
            {plan.returned ? (
              <span style={{ color: 'var(--ok)', fontWeight: 700 }}>帰着まで設計済み</span>
            ) : (
              <span style={{ color: 'var(--warn)', fontWeight: 700 }}>片道のみ（帰着別途）</span>
            )}
          </div>
        </div>
        <div className="trip-card__price-block">
          <div className="trip-card__per-person num">
            {plan.perPerson !== null ? `${plan.perPerson.toLocaleString()}円` : '要確認'}
            <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--ink-2)' }}>/人</span>
          </div>
          <div className="trip-card__total num">
            総額目安 {plan.total !== null ? `${plan.total.toLocaleString()}円` : '一部不明'}（{criteria.people}名）
          </div>
          {plan.budgetRemaining !== null && (
            <div
              className="num"
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: plan.budgetRemaining >= 0 ? 'var(--ok)' : 'var(--danger)',
              }}
            >
              {plan.budgetRemaining >= 0
                ? `予算内（余裕 ${plan.budgetRemaining.toLocaleString()}円/人）`
                : `予算超過（+${Math.abs(plan.budgetRemaining).toLocaleString()}円/人）`}
            </div>
          )}
        </div>
      </div>

      {/* Visual timeline strip with vehicle thumbnails */}
      <div className="visual-chain" aria-label="区間タイムライン">
        {plan.legs.map((leg, idx) => {
          const media = leg.listing ? primaryPhotoFor(leg.listing, photos) : null;
          const legYen = leg.costs.reduce((acc, c) => acc + (c.yen ?? 0), 0);
          return (
            <div key={`${plan.id}-leg-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className={`chain-step${leg.mode === 'transit' ? ' chain-step--transit' : ''}`}>
                {leg.mode === 'rental' && leg.listing && media ? (
                  <img
                    src={media.url}
                    alt={media.alt}
                    width={320}
                    height={180}
                    loading="lazy"
                    className="chain-step__thumb"
                    onError={e => {
                      e.currentTarget.src = fallbackSilhouetteFor(leg.listing!.body);
                    }}
                  />
                ) : (
                  <div
                    className="chain-step__thumb"
                    style={{ display: 'grid', placeItems: 'center', color: leg.mode === 'transit' ? 'var(--transit)' : 'var(--ink-2)' }}
                  >
                    {leg.mode === 'transit' ? <Bus size={24} aria-hidden="true" /> : <Footprints size={20} aria-hidden="true" />}
                  </div>
                )}
                <div className="chain-step__cities">
                  {cityShort(leg.from)} → {cityShort(leg.to)}
                </div>
                <div className="chain-step__meta">
                  {leg.mode === 'rental' && leg.listing ? (
                    <>
                      <Car size={11} style={{ display: 'inline', marginRight: 3, verticalAlign: '-1px' }} aria-hidden="true" />
                      {leg.listing.label}
                    </>
                  ) : leg.mode === 'transit' ? (
                    '公共交通機関（参考目安）'
                  ) : leg.mode === 'walk' ? (
                    '店舗間 徒歩移動'
                  ) : (
                    '店舗間 公共交通移動'
                  )}
                </div>
                <div className="chain-step__meta num">
                  {leg.road ? `約${Math.round(leg.road.km)}km・${formatDuration(leg.road.minutes)}` : '時間要確認'}
                  {legYen > 0 ? ` / ${legYen.toLocaleString()}円` : ''}
                </div>
              </div>
              {idx < plan.legs.length - 1 && (
                <div className="chain-arrow" aria-hidden="true">
                  <ArrowRight size={16} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Transparent ranking reasons */}
      <div className="reason-row">
        {plan.reasons.map(r => (
          <span key={r} className={`reason-tag${r.includes('完結') || r.includes('予算内') ? ' reason-tag--ok' : ''}`}>
            {r}
          </span>
        ))}
        {plan.checks.length > 0 && (
          <span className="reason-tag reason-tag--warn">要確認 {plan.checks.length}件</span>
        )}
      </div>

      <div className="trip-card__footer">
        <span style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
          {plan.returnOptions && plan.returnOptions.length > 0
            ? `帰宅候補 ${plan.returnOptions.length}件を比較可能`
            : '区間ごとの予約・費用詳細を確認'}
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onToggleCompare && (
            <button
              type="button"
              className="btn btn--sm"
              aria-pressed={compared}
              style={compared ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined}
              onClick={e => {
                e.stopPropagation();
                onToggleCompare(plan);
              }}
            >
              <Scale size={14} aria-hidden="true" />
              {compared ? '比較中' : '比較'}
            </button>
          )}
          <button
            type="button"
            className="btn btn--sm"
            aria-pressed={saved}
            onClick={e => {
              e.stopPropagation();
              onSavePlan(plan);
            }}
          >
            <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
            {saved ? '保存済み' : 'プラン保存'}
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={e => {
              e.stopPropagation();
              onOpenDetail(plan);
            }}
          >
            詳細・予約・観光を見る
          </button>
        </div>
      </div>
    </article>
  );
}
