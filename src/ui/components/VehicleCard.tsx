import { ArrowRight, Heart, Snowflake, Users } from 'lucide-react';
import type { Listing, Photo, Point, Pricing } from '../../core/models.js';
import { haversineKm, shopPoint } from '../../core/geo.js';
import { DEFAULT_PRICING } from '../../core/pricing.js';
import { shortDay } from '../../core/time.js';
import { fallbackSilhouetteFor, primaryPhotoFor } from '../lib/photos.js';

type Props = {
  listing: Listing;
  photos: Record<string, Photo[]>;
  pricing: Pricing | null;
  originPoint: Point | null;
  isFavorite: boolean;
  compact: boolean;
  priority: boolean;
  onToggleFavorite: (id: string) => void;
  onOpenDetail: (listing: Listing) => void;
  onPlanWithCar: (listing: Listing) => void;
};

export function VehicleCard({
  listing,
  photos,
  pricing,
  originPoint,
  isFavorite,
  compact,
  priority,
  onToggleFavorite,
  onOpenDetail,
  onPlanWithCar,
}: Props) {
  const media = primaryPhotoFor(listing, photos);
  const price24 = (pricing ?? DEFAULT_PRICING).tiers[0]?.yen ?? 2200;
  const pt = shopPoint(listing.pickup);
  const distKm = originPoint && pt ? Math.round(haversineKm(originPoint, pt)) : null;

  const returnSummary =
    listing.returnCompany?.replace(/[(（]株[)）]|株式会社|トヨタレンタリース/g, '').trim() ||
    listing.returnLabel.replace(/返却可能店舗.*$/, '').trim();
  const returnCitiesPreview = Array.from(
    new Set(listing.returns.map(r => (r.city ?? '').replace(/^.+?[都道府県]/, '').replace(/[市区町村]$/, '')).filter(Boolean)),
  ).slice(0, 5);

  if (compact) {
    return (
      <div className="vehicle-row">
        <img
          src={media.url}
          alt={media.alt}
          width={160}
          height={100}
          loading={priority ? 'eager' : 'lazy'}
          className="vehicle-row__thumb"
          onError={e => {
            e.currentTarget.src = fallbackSilhouetteFor(listing.body);
          }}
        />
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.9375rem' }}>{listing.label}</strong>
            <span style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>{listing.pickup.name} → {returnSummary}</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)', display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
            <span className="num">出発 {shortDay(listing.start)}〜{shortDay(listing.end)}</span>
            <span>{listing.seats ? `${listing.seats}人乗` : '定員要確認'}</span>
            {listing.winter && <span>冬タイヤ</span>}
            {listing.drivetrain && <span>{listing.drivetrain}</span>}
            {distKm !== null && <span className="num">直線約{distKm}km</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div className="num" style={{ fontWeight: 700, marginRight: 4 }}>{price24.toLocaleString()}円〜</div>
          <button type="button" className="btn btn--sm" onClick={() => onOpenDetail(listing)}>詳細</button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onPlanWithCar(listing)}>旅を探す</button>
        </div>
      </div>
    );
  }

  return (
    <article className="vehicle-card">
      <div className="vehicle-card__media">
        <img
          src={media.url}
          alt={media.alt}
          width={640}
          height={400}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          className="vehicle-card__img"
          onError={e => {
            e.currentTarget.src = fallbackSilhouetteFor(listing.body);
          }}
        />
        <span className="vehicle-card__photo-tag">
          {media.isSilhouette ? '参考シルエット' : '代表画像（実車と異なる場合あり）'}
        </span>
        <button
          type="button"
          className="vehicle-card__fav"
          aria-pressed={isFavorite}
          aria-label={isFavorite ? `${listing.label}をお気に入りから外す` : `${listing.label}をお気に入りに保存`}
          onClick={() => onToggleFavorite(listing.id)}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>

      <div className="vehicle-card__body">
        <div className="vehicle-card__top">
          <div style={{ minWidth: 0 }}>
            <h2 className="vehicle-card__name">{listing.label}</h2>
            <div className="vehicle-card__raw">{listing.rawName}</div>
          </div>
          <div className="vehicle-card__price">
            <div className="vehicle-card__yen num">{price24.toLocaleString()}円</div>
            <div className="vehicle-card__unit">24h〜 / 48h 4,400円</div>
          </div>
        </div>

        <div className="route-line" title={`${listing.pickup.name} → ${listing.returnLabel}`}>
          <span className="route-line__place">{listing.pickup.prefecture?.replace(/[都道府県]$/, '') ?? ''} {listing.pickup.name}</span>
          <ArrowRight size={14} style={{ flexShrink: 0, color: 'var(--ink-3)' }} aria-hidden="true" />
          <span className="route-line__place">{returnSummary}</span>
        </div>
        {returnCitiesPreview.length > 0 && (
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)', lineHeight: 1.35 }}>
            返却可（{listing.returns.length}店舗）：{returnCitiesPreview.join('・')}
            {listing.returns.length > returnCitiesPreview.length ? ' など' : ''}
          </div>
        )}

        <div className="vehicle-card__meta">
          <span className="num">出発期間：{shortDay(listing.start)}〜{shortDay(listing.end)}</span>
          {distKm !== null && <span className="num">直線約{distKm}km</span>}
        </div>

        <div className="spec-row">
          <span className="spec-tag">
            <Users size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
            {listing.seats ? `${listing.seats}人乗り` : '定員要確認'}
          </span>
          {listing.power && <span className="spec-tag">{listing.power}</span>}
          {listing.drivetrain && <span className="spec-tag">{listing.drivetrain}</span>}
          {listing.transmission && <span className="spec-tag">{listing.transmission}</span>}
          {listing.winter && (
            <span className="spec-tag spec-tag--winter">
              <Snowflake size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
              冬タイヤ
            </span>
          )}
          {listing.equipment.includes('ETC') && <span className="spec-tag">ETC</span>}
          {listing.equipment.includes('禁煙') && <span className="spec-tag">禁煙</span>}
        </div>

        <div className="vehicle-card__actions">
          <button type="button" className="btn btn--sm" onClick={() => onOpenDetail(listing)}>
            詳細・予約情報
          </button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onPlanWithCar(listing)}>
            この車で旅を探す
          </button>
        </div>
      </div>
    </article>
  );
}
