import { useEffect, useRef } from 'react';
import { ExternalLink, MapPin, X } from 'lucide-react';
import type { BookingState, Listing, Photo, Pricing } from '../../core/models.js';
import { googleMapsTransitUrl } from '../../core/geo.js';
import { DEFAULT_PRICING } from '../../core/pricing.js';
import { jstTime, shortDay } from '../../core/time.js';
import { fallbackSilhouetteFor, primaryPhotoFor } from '../lib/photos.js';
import { BookingHelper } from './BookingHelper.js';

type Props = {
  listing: Listing | null;
  photos: Record<string, Photo[]>;
  pricing: Pricing | null;
  originName: string;
  people: number;
  bookingState: BookingState;
  onBookingChange: (id: string, next: BookingState) => void;
  onPlanWithCar: (listing: Listing) => void;
  onClose: () => void;
};

export function VehicleDetailDialog({
  listing,
  photos,
  pricing,
  originName,
  people,
  bookingState,
  onBookingChange,
  onPlanWithCar,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (listing && !dialog.open) dialog.showModal();
    else if (!listing && dialog.open) dialog.close();
  }, [listing]);

  if (!listing) return <dialog ref={ref} onClose={onClose} />;

  const media = primaryPhotoFor(listing, photos);
  const rule = pricing ?? DEFAULT_PRICING;
  const accessUrl = googleMapsTransitUrl(
    originName || '現在地',
    `${listing.pickup.company} ${listing.pickup.name} ${listing.pickup.address ?? listing.pickup.prefecture ?? ''}`,
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="vehicle-detail-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog__head">
        <div>
          <h1 id="vehicle-detail-title" className="dialog__title">
            {listing.label}
          </h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
            掲載表記：{listing.rawName}
          </div>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="閉じる">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog__body">
        <div className="detail-grid detail-grid--2">
          <div>
            <figure style={{ margin: 0 }}>
              <img
                src={media.url}
                alt={media.alt}
                width={800}
                height={500}
                style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', borderRadius: 8, background: 'var(--surface-subtle)' }}
                onError={e => {
                  e.currentTarget.src = fallbackSilhouetteFor(listing.body);
                }}
              />
              <figcaption style={{ fontSize: '0.72rem', color: 'var(--ink-3)', marginTop: 6 }}>
                {media.photo ? (
                  <>
                    代表画像（実際の貸出車両と年式・カラー・グレードが異なる場合があります） / 出典：
                    <a href={media.photo.source} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>（{media.photo.author}・
                    <a href={media.photo.licenseUrl} target="_blank" rel="noopener noreferrer">{media.photo.license}</a>）
                  </>
                ) : (
                  'この車種の適切なライセンス写真が未登録のため、ボディタイプの参考シルエットを表示しています。'
                )}
              </figcaption>
            </figure>
          </div>

          <div>
            <table className="kv-table">
              <tbody>
                <tr>
                  <th scope="row">出発店舗</th>
                  <td>
                    <strong>{listing.pickup.company} {listing.pickup.name}</strong>
                    {listing.pickup.prefecture && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                        {listing.pickup.address ?? `${listing.pickup.prefecture} ${listing.pickup.city ?? ''}`}
                      </div>
                    )}
                    <a href={accessUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                      <MapPin size={12} aria-hidden="true" />
                      店舗への公共交通アクセスを確認
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  </td>
                </tr>
                <tr>
                  <th scope="row">返却可能エリア</th>
                  <td>
                    {listing.returnLabel}
                    {listing.returnSource && (
                      <div>
                        <a href={listing.returnSource} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem' }}>
                          公式の返却可能店舗一覧を見る（{listing.returns.length}店舗取得済み）
                        </a>
                      </div>
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">出発可能期間</th>
                  <td className="num">
                    {shortDay(listing.start)} 〜 {shortDay(listing.end)}（最大貸渡 {rule.maxHours}時間）
                  </td>
                </tr>
                <tr>
                  <th scope="row">公式基本料金</th>
                  <td className="num">
                    24時間まで {rule.tiers[0]?.yen.toLocaleString()}円 / 48時間まで {rule.tiers[1]?.yen.toLocaleString()}円（ワンウェイ料金込・免責補償別）
                  </td>
                </tr>
                <tr>
                  <th scope="row">車両条件</th>
                  <td>{listing.conditions ?? '公式記載なし（店舗確認が必要）'}</td>
                </tr>
                <tr>
                  <th scope="row">確認日時</th>
                  <td className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                    初回確認 {jstTime(Date.parse(listing.firstSeen))} / 最終確認 {jstTime(Date.parse(listing.lastSeen))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="detail-section">
          <h2>予約サポート</h2>
          <BookingHelper
            listing={listing}
            people={people}
            status={bookingState}
            onStatusChange={next => onBookingChange(listing.id, next)}
          />
        </div>

        {listing.returns.length > 0 && (
          <div className="detail-section">
            <h2>返却可能店舗（公式一覧より {listing.returns.length} 店舗）</h2>
            <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
              <table className="kv-table" style={{ fontSize: '0.8125rem' }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ paddingLeft: 10 }}>店舗名</th>
                    <th scope="col">住所</th>
                    <th scope="col">営業時間・備考</th>
                  </tr>
                </thead>
                <tbody>
                  {listing.returns.slice(0, 40).map(shop => (
                    <tr key={shop.id}>
                      <td style={{ paddingLeft: 10, fontWeight: 600 }}>{shop.name}</td>
                      <td>{shop.address ?? `${shop.prefecture ?? ''} ${shop.city ?? ''}`}</td>
                      <td>
                        {shop.hours.length > 0
                          ? `${String(Math.floor(shop.hours[0]!.open / 60)).padStart(2, '0')}:${String(shop.hours[0]!.open % 60).padStart(2, '0')}〜${String(Math.floor(shop.hours[0]!.close / 60)).padStart(2, '0')}:${String(shop.hours[0]!.close % 60).padStart(2, '0')}`
                          : '店舗確認'}
                        {shop.notes && <div style={{ color: 'var(--warn)', fontSize: '0.72rem' }}>{shop.notes}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="dialog__foot">
        <button type="button" className="btn" onClick={onClose}>閉じる</button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            onPlanWithCar(listing);
            onClose();
          }}
        >
          この車で往復・周遊プランを探す
        </button>
      </div>
    </dialog>
  );
}
