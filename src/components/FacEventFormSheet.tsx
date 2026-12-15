import { useState } from 'react';
import { todayIso } from '../lib/dates';
import { emptyRelation, normalizeEvent, POLARITY_TEXT, type EventForm, type RelationDraft } from '../lib/factions';
import type { FacEventInput, Person, Polarity, RelationInput } from '../lib/types';
import { DateField } from './DateField';
import { Close } from './Icons';
import { PersonPicker } from './PersonPicker';
import { Sheet } from './Sheet';

interface Props {
  id: string | null; // null＝新增
  initial: EventForm;
  people: Person[];
  busy: boolean;
  onSave: (event: FacEventInput, relations: RelationInput[]) => void;
  onCreatePerson: (name: string) => Promise<string | null>;
  onDelete?: () => void;
  onClose: () => void;
}

const POLS: Polarity[] = ['positive', 'negative', 'unclear'];

const Req = () => (
  <span className="req" aria-hidden="true">
    *
  </span>
);

/** 新增／編輯國民黨派系事件：日期、網址，加上摘要（一或多筆「誰 → 對象（傾向）細節」） */
export function FacEventFormSheet({ id, initial, people, busy, onSave, onCreatePerson, onDelete, onClose }: Props) {
  const [f, setF] = useState<EventForm>(initial);
  const [error, setError] = useState('');
  const heading = id ? '編輯事件' : '新增事件';
  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const setRel = (i: number, patch: Partial<RelationDraft>) =>
    setF((prev) => ({ ...prev, relations: prev.relations.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));

  const save = () => {
    const r = normalizeEvent(f);
    if (!r.ok) return setError(r.error);
    setError('');
    onSave(r.value.event, r.value.relations);
  };

  return (
    <Sheet
      closeOnBackdrop={false}
      label={heading}
      head={<h2 style={{ fontSize: 18 }}>{heading}</h2>}
      headBorder
      onClose={onClose}
      height="94%"
      zIndex={11}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? '儲存中…' : '儲存'}
          </button>
        </>
      }
    >
      <form className="form-body" onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="fac-date-url">
          <label className="field">
            <span>
              日期
              <Req />
            </span>
            <DateField value={f.date} onChange={(v) => set('date', v)} today={todayIso()} ariaLabel="日期" />
          </label>
          <label className="field">
            <span>
              新聞網址
              <Req />
            </span>
            <input type="url" inputMode="url" placeholder="https://" value={f.url} onChange={(e) => set('url', e.target.value)} />
          </label>
        </div>

        <div className="field" role="group" aria-label="摘要（必填）">
          <span>
            摘要
            <Req />
          </span>
          {f.relations.map((r, i) => (
            <div key={i} className="fac-rel-edit">
              <div className="fac-rel-row">
                <span className="fac-rel-label">誰</span>
                <PersonPicker label="誰" people={people} value={r.from} onChange={(v) => setRel(i, { from: v })} onCreate={onCreatePerson} />
                {f.relations.length > 1 && (
                  <button
                    type="button"
                    className="fac-rel-remove"
                    aria-label="刪除這一筆"
                    onClick={() => set('relations', f.relations.filter((_, j) => j !== i))}
                  >
                    <Close />
                  </button>
                )}
              </div>
              <div className="fac-rel-row">
                <span className="fac-rel-label" aria-hidden="true">
                  →
                </span>
                <PersonPicker
                  label="對象"
                  people={people}
                  value={r.to}
                  onChange={(v) => setRel(i, { to: v })}
                  onCreate={onCreatePerson}
                  placeholder="對象（可空）"
                />
              </div>
              {r.to.length > 0 && (
                <div className="chips">
                  {POLS.map((p) => (
                    <button key={p} type="button" className={`chip pol-chip-${p}`} aria-pressed={r.polarity === p} onClick={() => setRel(i, { polarity: p })}>
                      {POLARITY_TEXT[p]}
                    </button>
                  ))}
                </div>
              )}
              <input
                type="text"
                aria-label="細節"
                placeholder={r.to.length ? '細節，例如 聲援、反對、合作' : '細節（可空）'}
                value={r.detail}
                onChange={(e) => setRel(i, { detail: e.target.value })}
              />
            </div>
          ))}
          <button type="button" className="fac-add-rel" onClick={() => set('relations', [...f.relations, emptyRelation()])}>
            ＋ 再加一筆
          </button>
          <span className="field-hint">箭頭兩邊都可以選多人（例如 甲、乙 → 丙、丁）。只牽涉一方時，對象留空。</span>
        </div>

        <label className="field">
          備註
          <textarea value={f.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {onDelete && (
          <button type="button" className="fac-text-btn btn-danger-text" style={{ alignSelf: 'flex-start' }} onClick={onDelete}>
            刪除這則事件
          </button>
        )}
      </form>
    </Sheet>
  );
}
