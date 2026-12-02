import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Criteria, Plan } from '../../core/models.js';
import { jstTime } from '../../core/time.js';

type Props = {
  open: boolean;
  plans: Plan[];
  criteria: Criteria;
  onRemove: (id: string) => void;
  onOpenDetail: (plan: Plan) => void;
  onClose: () => void;
};

function fmtMin(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h}時間${r > 0 ? `${r}分` : ''}` : `${r}分`;
}

export function PlanCompareDialog({ open, plans, criteria, onRemove, onOpenDetail, onClose }: Props) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  const minPerPerson = Math.min(...plans.map(p => p.perPerson ?? Infinity));
  const minDrive = Math.min(...plans.map(p => p.drive));

  return (
    <dialog
      ref={ref}
      aria-labelledby="compare-dialog-title"
      onClose={onClose}
      style={{ maxWidth: 'min(960px, calc(100vw - 24px))' }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog__head">
        <div>
          <h1 id="compare-dialog-title" className="dialog__title">
            選択した旅行プランの横並び比較（{plans.length}件・{criteria.people}名）
          </h1>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="閉じる">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog__body">
        {plans.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-2)' }}>比較するプランが選択されていません。</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="kv-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 130 }}>比較項目</th>
                  {plans.map((p, idx) => (
                    <th key={p.id} scope="col" style={{ color: 'var(--ink)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span>候補 {idx + 1}</span>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onRemove(p.id)}
                          aria-label={`候補${idx + 1}を比較から外す`}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">1人あたり目安</th>
                  {plans.map(p => (
                    <td key={p.id} className="num" style={{ fontWeight: 800, fontSize: '1.05rem', color: p.perPerson === minPerPerson ? 'var(--ok)' : 'var(--ink)' }}>
                      {p.perPerson !== null ? `${p.perPerson.toLocaleString()}円` : '要確認'}
                      {p.perPerson === minPerPerson && plans.length > 1 && (
                        <span className="badge-kind badge-kind--official">最安</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">グループ総額</th>
                  {plans.map(p => (
                    <td key={p.id} className="num">
                      {p.total !== null ? `${p.total.toLocaleString()}円` : '一部不明'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">区間・利用車種</th>
                  {plans.map(p => (
                    <td key={p.id} style={{ fontSize: '0.8125rem' }}>
                      {p.legs
                        .filter(l => l.mode === 'rental' || l.mode === 'transit')
                        .map((l, i) => (
                          <div key={i} style={{ marginBottom: 4 }}>
                            <strong>{l.listing ? l.listing.label : '公共交通目安'}</strong>
                            <div style={{ color: 'var(--ink-2)', fontSize: '0.75rem' }}>
                              {l.from.name} → {l.to.name}
                            </div>
                          </div>
                        ))}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">日時</th>
                  {plans.map(p => (
                    <td key={p.id} className="num" style={{ fontSize: '0.8125rem' }}>
                      {jstTime(p.start)} 〜 {jstTime(p.end)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">累計運転目安</th>
                  {plans.map(p => (
                    <td key={p.id} className="num">
                      {fmtMin(p.drive)}（レンタカー{p.rentalCount}台）
                      {p.drive === minDrive && plans.length > 1 && (
                        <span className="badge-kind badge-kind--input">運転最短</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">帰着状況</th>
                  {plans.map(p => (
                    <td key={p.id}>
                      {p.returned ? (
                        <span style={{ color: 'var(--ok)', fontWeight: 700 }}>
                          {p.legs.some(l => l.mode === 'transit') ? '公共交通併用で帰着' : 'レンタカーで完結'}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--warn)', fontWeight: 700 }}>片道のみ</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">要確認事項</th>
                  {plans.map(p => (
                    <td key={p.id} className="num">{p.checks.length}件</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">詳細</th>
                  {plans.map(p => (
                    <td key={p.id}>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => {
                          onClose();
                          onOpenDetail(p);
                        }}
                      >
                        詳細・予約を開く
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dialog__foot">
        <button type="button" className="btn btn--primary" onClick={onClose}>閉じる</button>
      </div>
    </dialog>
  );
}
