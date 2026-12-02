import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Criteria, RoadPolicy } from '../../core/models.js';
import { defaults } from '../../core/models.js';
import { bodyOptions } from '../../core/vehicles.js';

type Props = {
  open: boolean;
  criteria: Criteria;
  onChange: (patch: Partial<Criteria>) => void;
  onReset: () => void;
  onClose: () => void;
};

export function FilterDialog({ open, criteria, onChange, onReset, onClose }: Props) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" light dismiss (Modern Web Guidance)
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const num = (v: string) => (v.trim() === '' ? null : Number(v));

  return (
    <dialog
      ref={ref}
      aria-labelledby="filter-dialog-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog__head">
        <h1 id="filter-dialog-title" className="dialog__title">
          詳細検索条件・費用設定
        </h1>
        <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="閉じる">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog__body">
        <div className="detail-grid detail-grid--2">
          <fieldset style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12, margin: 0 }}>
            <legend style={{ fontSize: '0.8125rem', fontWeight: 700, padding: '0 6px' }}>車両・装備条件</legend>
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="field">
                <label className="field__label" htmlFor="f-body">ボディタイプ</label>
                <select id="f-body" className="select" value={criteria.body} onChange={e => onChange({ body: e.target.value })}>
                  <option value="">指定なし</option>
                  {bodyOptions.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor="f-power">パワートレイン</label>
                <select id="f-power" className="select" value={criteria.power} onChange={e => onChange({ power: e.target.value })}>
                  <option value="">指定なし</option>
                  <option value="HEV">ハイブリッド（HEV/HV）</option>
                  <option value="gasoline">ガソリン</option>
                  <option value="EV">電気自動車（EV）</option>
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor="f-seats">最低乗車定員</label>
                <select
                  id="f-seats"
                  className="select"
                  value={criteria.seats ?? ''}
                  onChange={e => onChange({ seats: num(e.target.value) })}
                >
                  <option value="">指定なし</option>
                  {[2, 4, 5, 7, 8].map(s => (
                    <option key={s} value={s}>{s}人乗り以上</option>
                  ))}
                </select>
              </div>
              <div className="quick-toggles">
                <label className="check-pill">
                  <input type="checkbox" checked={criteria.at} onChange={e => onChange({ at: e.target.checked })} />
                  AT限定のみ
                </label>
                <label className="check-pill">
                  <input type="checkbox" checked={criteria.winter} onChange={e => onChange({ winter: e.target.checked })} />
                  冬タイヤ必須
                </label>
                <label className="check-pill">
                  <input type="checkbox" checked={criteria.four} onChange={e => onChange({ four: e.target.checked })} />
                  4WD必須
                </label>
              </div>
            </div>
          </fieldset>

          <fieldset style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12, margin: 0 }}>
            <legend style={{ fontSize: '0.8125rem', fontWeight: 700, padding: '0 6px' }}>経路・アクセス・運転条件</legend>
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="field">
                <label className="field__label" htmlFor="f-access">出発地から貸出店舗までの距離上限</label>
                <select
                  id="f-access"
                  className="select"
                  value={criteria.accessKm ?? ''}
                  onChange={e => onChange({ accessKm: num(e.target.value) })}
                >
                  <option value="">自動（出発地指定時は約90km圏内）</option>
                  <option value="15">直線 15km 以内（近場優先）</option>
                  <option value="30">直線 30km 以内</option>
                  <option value="60">直線 60km 以内</option>
                  <option value="120">直線 120km 以内</option>
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor="f-return-to">最終帰着地点（未指定なら出発地と同じ）</label>
                <input
                  id="f-return-to"
                  type="text"
                  className="input"
                  placeholder="例：東京駅、大阪駅"
                  value={criteria.returnTo}
                  onChange={e => onChange({ returnTo: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="field">
                  <label className="field__label" htmlFor="f-via">立ち寄りたい都市</label>
                  <input
                    id="f-via"
                    type="text"
                    className="input"
                    placeholder="例：京都、仙台"
                    value={criteria.via}
                    onChange={e => onChange({ via: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="f-avoid">避けたい地域</label>
                  <input
                    id="f-avoid"
                    type="text"
                    className="input"
                    placeholder="例：青森"
                    value={criteria.avoid}
                    onChange={e => onChange({ avoid: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div className="field">
                  <label className="field__label" htmlFor="f-cars">最大乗り継ぎ台数</label>
                  <select id="f-cars" className="select" value={criteria.cars} onChange={e => onChange({ cars: Number(e.target.value) })}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <option key={n} value={n}>最大{n}台</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="f-drivers">運転可能人数</label>
                  <select id="f-drivers" className="select" value={criteria.drivers} onChange={e => onChange({ drivers: Number(e.target.value) })}>
                    {[1, 2, 3, 4].map(n => (
                      <option key={n} value={n}>{n}名</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="f-license">免許取得年数</label>
                  <input
                    id="f-license"
                    type="number"
                    min={0}
                    max={60}
                    className="input"
                    placeholder="年"
                    value={criteria.licenseYears ?? ''}
                    onChange={e => onChange({ licenseYears: num(e.target.value) })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="field">
                  <label className="field__label" htmlFor="f-sight">観光確保時間（分/区間）</label>
                  <input
                    id="f-sight"
                    type="number"
                    min={0}
                    max={480}
                    step={30}
                    className="input"
                    value={criteria.sightseeing}
                    onChange={e => onChange({ sightseeing: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="f-maxdrive">1日最大運転時間（時間）</label>
                  <input
                    id="f-maxdrive"
                    type="number"
                    min={2}
                    max={18}
                    className="input"
                    value={criteria.maxDrive}
                    onChange={e => onChange({ maxDrive: Number(e.target.value) || 10 })}
                  />
                </div>
              </div>
            </div>
          </fieldset>
        </div>

        <fieldset style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12, marginTop: 14 }}>
          <legend style={{ fontSize: '0.8125rem', fontWeight: 700, padding: '0 6px' }}>料金・高速道路・旅行予算の前提</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
            <div className="field">
              <label className="field__label" htmlFor="f-budget">1人あたり予算上限（円）</label>
              <input
                id="f-budget"
                type="number"
                step={1000}
                min={1000}
                className="input"
                placeholder="例：10000"
                value={criteria.budget ?? ''}
                onChange={e => onChange({ budget: num(e.target.value) })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-road">高速道路の利用方針</label>
              <select id="f-road" className="select" value={criteria.road} onChange={e => onChange({ road: e.target.value as RoadPolicy })}>
                <option value="express">高速道路中心</option>
                <option value="mixed">一部高速道路</option>
                <option value="local">一般道中心</option>
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-fuel">ガソリン単価（円/L）</label>
              <input
                id="f-fuel"
                type="number"
                min={100}
                max={300}
                className="input"
                value={criteria.fuelPrice}
                onChange={e => onChange({ fuelPrice: Number(e.target.value) || defaults.fuelPrice })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-kmpl">想定実燃費上書き（km/L）</label>
              <input
                id="f-kmpl"
                type="number"
                step={0.5}
                min={5}
                max={40}
                className="input"
                placeholder="車種別自動"
                value={criteria.kmPerL ?? ''}
                onChange={e => onChange({ kmPerL: num(e.target.value) })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-hotel">宿泊費合計（円）</label>
              <input
                id="f-hotel"
                type="number"
                step={1000}
                min={0}
                className="input"
                placeholder="任意入力"
                value={criteria.hotel ?? ''}
                onChange={e => onChange({ hotel: num(e.target.value) })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-food">食費・観光費合計（円）</label>
              <input
                id="f-food"
                type="number"
                step={1000}
                min={0}
                className="input"
                placeholder="任意入力"
                value={criteria.food ?? ''}
                onChange={e => onChange({ food: num(e.target.value) })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="f-transit-fare">復路バス・鉄道運賃（1人・円）</label>
              <input
                id="f-transit-fare"
                type="number"
                step={500}
                min={0}
                className="input"
                placeholder="未入力なら参考概算"
                value={criteria.transitFare ?? ''}
                onChange={e => onChange({ transitFare: num(e.target.value) })}
              />
            </div>
          </div>

          <div className="quick-toggles" style={{ marginTop: 10 }}>
            <label className="check-pill">
              <input type="checkbox" checked={criteria.waiver} onChange={e => onChange({ waiver: e.target.checked })} />
              免責補償（1,100円/24h）を含める
            </label>
            <label className="check-pill">
              <input type="checkbox" checked={criteria.home} onChange={e => onChange({ home: e.target.checked })} />
              帰宅必須（出発地/帰着地へ戻る経路のみ）
            </label>
            <label className="check-pill">
              <input type="checkbox" checked={criteria.publicTransit} onChange={e => onChange({ publicTransit: e.target.checked })} />
              公共交通機関（バス・鉄道）の併用を許可
            </label>
            <label className="check-pill">
              <input type="checkbox" checked={criteria.overnight} onChange={e => onChange({ overnight: e.target.checked })} />
              宿泊ありの旅程を許可
            </label>
          </div>
        </fieldset>
      </div>

      <div className="dialog__foot">
        <button type="button" className="btn" onClick={onReset}>
          条件をリセット
        </button>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          この条件で結果を見る
        </button>
      </div>
    </dialog>
  );
}
