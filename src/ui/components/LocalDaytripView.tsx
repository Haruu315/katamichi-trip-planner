import { ArrowRight, Car, Clock, Compass, ExternalLink, MapPin, Phone, Snowflake, Users } from 'lucide-react';
import type { Criteria, Listing, LocalDaytripDeal, Photo, Place, RelaxationSuggestion } from '../../core/models.js';
import { googleMapsTransitUrl } from '../../core/geo.js';
import { shortDay } from '../../core/time.js';
import { fallbackSilhouetteFor, primaryPhotoFor } from '../lib/photos.js';
import { PlaceInput } from './PlaceInput.js';

const KM_PRESETS = [100, 200, 300, 400];
const AREA_SHORTCUTS = [
  { label: '全国すべて', origin: '' },
  { label: '東京・関東近辺', origin: '東京駅' },
  { label: '仙台・東北', origin: '仙台駅' },
  { label: '名古屋・東海', origin: '名古屋駅' },
  { label: '大阪・京都', origin: '大阪駅' },
];
const TIER_LABELS = {
  'very-close': { text: '超近場（〜35km）', cls: 'badge-kind--official' },
  close: { text: '近場（〜75km）', cls: 'badge-kind--input' },
  suburban: { text: '近郊・日帰り圏（〜100km+）', cls: 'badge-kind--estimate' },
} as const;

type Props = {
  deals: LocalDaytripDeal[];
  criteria: Criteria;
  photos: Record<string, Photo[]>;
  originPlace: Place | null;
  returnPlace: Place | null;
  suggestions: RelaxationSuggestion[];
  onCriteriaChange: (patch: Partial<Criteria>) => void;
  onOpenListing: (listing: Listing) => void;
};

export function LocalDaytripView({
  deals,
  criteria,
  photos,
  originPlace,
  returnPlace,
  suggestions,
  onCriteriaChange,
  onOpenListing,
}: Props) {
  const driveKm = criteria.freeDriveKm ?? 200;
  const returnMaxKm = criteria.localReturnMaxKm ?? 100;
  const is48h = criteria.days >= 2;
  const originLabel = originPlace?.name || '出発地';
  const returnTargetLabel = returnPlace?.name || originPlace?.name || '出発店舗';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Dedicated free-drive / car-share replacement control bar */}
      <section className="local-controls" aria-label="カーシェア代わり検索の条件設定">
        <div className="local-controls__intro">
          <strong style={{ fontSize: '0.95rem' }}>
            出発店舗と返却店舗が比較的近い車両を一覧抽出（カーシェア代わり・距離料金0円）
          </strong>
          <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: 'var(--ink-2)' }}>
            東京近辺（多摩・23区・神奈川・御殿場・成田など）をはじめ、出発地点と返却地点が比較的近い「片道GO!」車両をすべて表示します。1日旅行やみんなを送迎した後に近場の店舗へ返す運用に使えます。
          </p>
        </div>

        {/* Neutral regional quick jump */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-2)', marginRight: 4 }}>エリア絞り込み：</span>
          {AREA_SHORTCUTS.map(a => {
            const active = criteria.origin === a.origin;
            return (
              <button
                key={a.label}
                type="button"
                className={`btn btn--sm${active ? ' btn--primary' : ''}`}
                onClick={() => onCriteriaChange({ origin: a.origin, originLat: null, originLon: null })}
              >
                {a.label}
              </button>
            );
          })}
        </div>

        <div className="local-controls__grid">
          <div className="field">
            <label className="field__label" htmlFor="local-return-to">
              返却したい場所（地元・帰着地）
            </label>
            <PlaceInput
              id="local-return-to"
              value={criteria.returnTo}
              placeholder="例：東京駅、新宿駅（空欄＝出発地と同じ）"
              compact={true}
              onChange={v => onCriteriaChange({ returnTo: v })}
            />
          </div>

          <div className="field">
            <span className="field__label">利用時間枠</span>
            <div className="segmented" role="group" aria-label="利用時間枠">
              <button
                type="button"
                aria-pressed={!is48h}
                onClick={() => onCriteriaChange({ days: 1 })}
              >
                24時間（2,200円）
              </button>
              <button
                type="button"
                aria-pressed={is48h}
                onClick={() => onCriteriaChange({ days: 2 })}
              >
                48時間（4,400円）
              </button>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="local-km">
              想定ドライブ総距離（往復＋送迎）
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {KM_PRESETS.map(km => (
                <button
                  key={km}
                  type="button"
                  className={`btn btn--sm${driveKm === km ? ' btn--primary' : ''}`}
                  onClick={() => onCriteriaChange({ freeDriveKm: km })}
                >
                  {km}km
                </button>
              ))}
              <input
                id="local-km"
                type="number"
                min={20}
                max={1200}
                step={20}
                className="input num"
                style={{ width: 88, minHeight: 36, padding: '4px 8px' }}
                value={driveKm}
                onChange={e => onCriteriaChange({ freeDriveKm: Number(e.target.value) || 200 })}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>km</span>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="local-ret-km">
              返却店舗〜{returnTargetLabel}の距離上限
            </label>
            <select
              id="local-ret-km"
              className="select"
              style={{ minHeight: 38, padding: '4px 10px' }}
              value={returnMaxKm}
              onChange={e => onCriteriaChange({ localReturnMaxKm: Number(e.target.value) })}
            >
              <option value={35}>直線 35km 以内（超近場）</option>
              <option value={70}>直線 70km 以内（近場・隣県）</option>
              <option value={100}>直線 100km 以内（近郊・日帰り圏すべて）</option>
              <option value={150}>直線 150km 以内（広域）</option>
            </select>
          </div>
        </div>
      </section>

      {deals.length === 0 ? (
        <div className="empty-box">
          <h2>近場で借りて近場に返せる対象車両が見つかりませんでした</h2>
          <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', margin: '0 0 8px' }}>
            現在掲載中の車両のうち、出発店舗と返却可能店舗の両方が指定距離内に収まる候補が0件でした。返却距離上限を広げるか、出発地を変更してお試しください。
          </p>
          <div className="relax-list">
            {suggestions.map(s => (
              <div key={s.label} className="relax-item">
                <div>
                  <strong>{s.label}</strong>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{s.reason}</div>
                </div>
                <button type="button" className="btn btn--sm btn--primary" onClick={() => onCriteriaChange(s.patch)}>
                  この条件を試す
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {deals.map(deal => {
            const { listing, returnShop, comparison } = deal;
            const media = primaryPhotoFor(listing, photos);
            const pickupAccessUrl = googleMapsTransitUrl(
              originPlace?.name || '現在地',
              `${listing.pickup.company} ${listing.pickup.name} ${listing.pickup.address ?? ''}`,
            );
            const returnHomeUrl = googleMapsTransitUrl(
              `${returnShop.name} ${returnShop.address ?? ''}`,
              returnPlace?.name || originPlace?.name || `${listing.pickup.name} ${listing.pickup.prefecture ?? ''}`,
            );
            const isCheaper = comparison.savingsVsCarShare > 0;

            return (
              <article key={deal.id} className="local-card">
                <div className="local-card__main">
                  {/* Vehicle photo */}
                  <div className="local-card__photo-wrap">
                    <img
                      src={media.url}
                      alt={media.alt}
                      width={400}
                      height={250}
                      loading="lazy"
                      className="local-card__photo"
                      onError={e => {
                        e.currentTarget.src = fallbackSilhouetteFor(listing.body);
                      }}
                    />
                    <span className="vehicle-card__photo-tag">
                      {media.isSilhouette ? '参考シルエット' : '代表画像'}
                    </span>
                  </div>

                  {/* Info & comparison */}
                  <div className="local-card__body">
                    <div className="local-card__head">
                      <div>
                        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                          {listing.label}
                          <span className={`badge-kind ${TIER_LABELS[deal.proximityTier].cls}`}>
                            {TIER_LABELS[deal.proximityTier].text}
                          </span>
                          <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--ink-2)', marginLeft: 8 }}>
                            出発期間 {shortDay(listing.start)}〜{shortDay(listing.end)}
                          </span>
                        </h2>
                        <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)', marginTop: 2 }}>
                          掲載表記：{listing.rawName}（受取↔最寄返却：直線約{deal.pickupToReturnKm}km）
                        </div>
                      </div>

                      <div className="local-card__savings">
                        <div className="num" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink)' }}>
                          {comparison.katamichiPerPerson.toLocaleString()}円
                          <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--ink-2)' }}>/人</span>
                        </div>
                        <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                          片道GO! 総額目安 {comparison.katamichiTotal.toLocaleString()}円（{criteria.people}名・{comparison.driveKm}km）
                        </div>
                        {isCheaper ? (
                          <div className="badge-kind badge-kind--official num" style={{ marginLeft: 0, marginTop: 4 }}>
                            カーシェア参考比 約{comparison.savingsVsCarShare.toLocaleString()}円おトク目安
                          </div>
                        ) : (
                          <div className="badge-kind badge-kind--estimate num" style={{ marginLeft: 0, marginTop: 4 }}>
                            短距離のためカーシェアとほぼ同等目安
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 4-step operational flow */}
                    <ol className="local-flow" aria-label="1日フリードライブ運用の流れ">
                      <li className="local-flow__step">
                        <span className="local-flow__num">1</span>
                        <div>
                          <strong>受取：{listing.pickup.name}</strong>
                          <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                            {listing.pickup.prefecture} {listing.pickup.city ?? ''}
                            {deal.pickupFromOriginKm !== null ? `（${originLabel}から直線約${deal.pickupFromOriginKm}km）` : ''}
                          </div>
                        </div>
                      </li>
                      <li className="local-flow__arrow" aria-hidden="true"><ArrowRight size={14} /></li>
                      <li className="local-flow__step local-flow__step--drive">
                        <span className="local-flow__num">2</span>
                        <div>
                          <strong>
                            <Car size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                            自由ドライブ・みんなを送迎
                          </strong>
                          <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                            <Clock size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
                            最大{comparison.hoursTier}時間 ／ 想定{comparison.driveKm}km（距離料金 0円）
                          </div>
                        </div>
                      </li>
                      <li className="local-flow__arrow" aria-hidden="true"><ArrowRight size={14} /></li>
                      <li className="local-flow__step">
                        <span className="local-flow__num">3</span>
                        <div>
                          <strong>最寄り返却：{returnShop.name}</strong>
                          <div className="num" style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
                            {deal.returnToOriginKm !== null
                              ? `${returnTargetLabel}まで直線約${deal.returnToOriginKm}km`
                              : `出発店舗から直線約${deal.pickupToReturnKm}km`}
                            {deal.closestReturnToPickup.id !== returnShop.id && (
                              <> ／ 出発店舗から最短は{deal.closestReturnToPickup.name}（約{deal.pickupToReturnKm}km）</>
                            )}
                          </div>
                          {deal.returnCities.length > 0 && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)', marginTop: 2 }}>
                              返却可能エリア（全{listing.returns.length}店舗）：{deal.returnCities.join('・')}
                            </div>
                          )}
                        </div>
                      </li>
                    </ol>

                    {/* Car-share vs Regular Rental reference comparison table */}
                    <div className="compare-strip">
                      <div className="compare-box compare-box--highlight">
                        <div className="compare-box__title">片道GO!（{comparison.hoursTier}h＋{comparison.driveKm}km）</div>
                        <div className="compare-box__val num">{comparison.katamichiTotal.toLocaleString()}円</div>
                        <div className="compare-box__sub">
                          {comparison.katamichiCosts.map(c => `${c.label.replace(/（.*?）/g, '')} ${c.yen?.toLocaleString()}円`).join(' ＋ ')}
                        </div>
                      </div>
                      <div className="compare-box">
                        <div className="compare-box__title">カーシェア参考目安（20円/km込）</div>
                        <div className="compare-box__val num">{comparison.carShareRefTotal.toLocaleString()}円</div>
                        <div className="compare-box__sub num">
                          1人あたり約{comparison.carShareRefPerPerson.toLocaleString()}円（燃料込・距離課金あり）
                        </div>
                      </div>
                      <div className="compare-box">
                        <div className="compare-box__title">通常レンタカー参考目安</div>
                        <div className="compare-box__val num">{comparison.normalRentalRefTotal.toLocaleString()}円</div>
                        <div className="compare-box__sub">基本料金＋ガソリン代目安</div>
                      </div>
                    </div>

                    {/* Specs + Reachable daytrip spots */}
                    <div className="spec-row">
                      <span className="spec-tag">
                        <Users size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
                        {listing.seats ? `${listing.seats}人乗り` : '定員要確認'}
                      </span>
                      {listing.power && <span className="spec-tag">{listing.power}</span>}
                      {listing.drivetrain && <span className="spec-tag">{listing.drivetrain}</span>}
                      {listing.winter && (
                        <span className="spec-tag spec-tag--winter">
                          <Snowflake size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
                          冬タイヤ
                        </span>
                      )}
                      {deal.reachableSpots.length > 0 && (
                        <span className="spec-tag">
                          <Compass size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" />
                          行ける目安：{deal.reachableSpots.map(s => s.name.split('（')[0]).slice(0, 3).join('・')}
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="local-card__actions">
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <a href={pickupAccessUrl} target="_blank" rel="noopener noreferrer" className="btn btn--sm">
                          <MapPin size={13} aria-hidden="true" />
                          受取店舗への経路
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        <a href={returnHomeUrl} target="_blank" rel="noopener noreferrer" className="btn btn--sm">
                          <MapPin size={13} aria-hidden="true" />
                          返却後の帰宅経路
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </div>
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => onOpenListing(listing)}>
                        <Phone size={13} aria-hidden="true" />
                        返却店舗一覧・電話予約メモを開く
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--ink-3)' }}>
            ※{deals[0]!.comparison.note} 返却店舗が指定範囲内かどうかは予約電話時に必ず確認してください。
          </p>
        </div>
      )}
    </div>
  );
}
