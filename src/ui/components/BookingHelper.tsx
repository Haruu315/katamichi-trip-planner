import { useState } from 'react';
import { Check, Copy, ExternalLink, Phone } from 'lucide-react';
import type { BookingState, Listing } from '../../core/models.js';
import { OFFICIAL } from '../../core/models.js';
import { jstTime, shortDay } from '../../core/time.js';
import { BOOKING_LABELS } from '../lib/storage.js';

const CHECK_ITEMS = [
  '対象車両がまだ空き・予約可能か',
  '出発希望日時と貸渡期間（最大48時間）',
  '返却希望店舗と営業時間',
  '免責補償・NOC補償・ETC貸出料金',
  '運転者の年齢・免許取得年数条件',
  '複数人運転時の手続き・乗車定員',
  '冬タイヤ・4WD・禁煙などの装備',
];

type Props = {
  listing: Listing;
  departTime?: number;
  returnTime?: number;
  returnShopName?: string;
  people?: number;
  status: BookingState;
  onStatusChange: (next: BookingState) => void;
};

export function BookingHelper({
  listing,
  departTime,
  returnTime,
  returnShopName,
  people = 1,
  status,
  onStatusChange,
}: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  const departStr = departTime ? jstTime(departTime) : `${shortDay(listing.start)}〜${shortDay(listing.end)}の間で希望日時`;
  const returnStr = returnTime ? jstTime(returnTime) : '出発から48時間以内';
  const retTarget = returnShopName ?? listing.returnLabel;

  const phoneScript = [
    `「片道GO!の掲載車両の予約確認をお願いしたいです。」`,
    `・対象車両：${listing.rawName}`,
    `・出発店舗：${listing.pickup.company} ${listing.pickup.name}`,
    `・出発希望：${departStr}`,
    `・返却希望：${retTarget}（${returnStr}頃）`,
    `・利用人数：${people}名（免責補償の追加可否・必要条件も確認したいです）`,
  ].join('\n');

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="booking-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <strong>電話予約サポート（片道GO!はWeb予約非対応）</strong>
          <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>
            掲載中＝予約可能の保証ではありません。必ず指定窓口へお電話で空き状況を確認してください。
          </div>
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.75rem' }}>
          <span>予約状況</span>
          <select
            className="select"
            style={{ minHeight: 36, padding: '4px 8px', width: 'auto', fontSize: '0.8125rem' }}
            value={status}
            onChange={e => onStatusChange(e.target.value as BookingState)}
          >
            {(Object.entries(BOOKING_LABELS) as [BookingState, string][]).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {listing.phone && (
          <a className="btn btn--primary btn--sm" href={`tel:${listing.phone.replace(/[^\d+]/g, '')}`}>
            <Phone size={14} aria-hidden="true" />
            電話する（{listing.phone}）
          </a>
        )}
        {listing.phone && (
          <button type="button" className="btn btn--sm" onClick={() => copyText('phone', listing.phone!)}>
            {copied === 'phone' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied === 'phone' ? '番号コピー済み' : '電話番号コピー'}
          </button>
        )}
        {listing.number && (
          <button type="button" className="btn btn--sm" onClick={() => copyText('car', listing.number!)}>
            {copied === 'car' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied === 'car' ? '車両番号コピー済み' : `車両番号コピー（${listing.number}）`}
          </button>
        )}
        <button type="button" className="btn btn--sm" onClick={() => copyText('script', phoneScript)}>
          {copied === 'script' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {copied === 'script' ? 'メモをコピー済み' : '電話メモをコピー'}
        </button>
        <a className="btn btn--sm" href={listing.source || OFFICIAL} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} aria-hidden="true" />
          公式掲載ページ
        </a>
      </div>

      {listing.reservationOffice && (
        <div style={{ fontSize: '0.75rem', color: 'var(--ink-2)', marginTop: 8 }}>
          予約窓口：{listing.reservationOffice}
        </div>
      )}

      <pre className="booking-script">{phoneScript}</pre>

      <details>
        <summary style={{ fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>
          電話時の確認チェックリスト（{Object.values(checked).filter(Boolean).length}/{CHECK_ITEMS.length}）
        </summary>
        <div className="checklist">
          {CHECK_ITEMS.map((item, idx) => (
            <label key={item}>
              <input
                type="checkbox"
                checked={!!checked[idx]}
                onChange={e => setChecked(prev => ({ ...prev, [idx]: e.target.checked }))}
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
