import { useState } from 'react';
import { todayIso } from '../lib/dates';
import { factionLook, factionOptions, groupByFaction, normalizeEvent, type DppEventInput, type DppPerson, type EventForm } from '../lib/dpp';
import { DateField } from './DateField';
import { Sheet } from './Sheet';

interface Props {
  id: string | null; // null＝新增
  initial: EventForm;
  people: DppPerson[];
  busy: boolean;
  onSave: (value: DppEventInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const Req = () => (
  <span className="req" aria-hidden="true">
    *
  </span>
);

/** 新增／編輯民進黨新聞：日期、網址、一句話摘要、放在哪一頁、備註 */
export function DppEventForm({ id, initial, people, busy, onSave, onDelete, onClose }: Props) {
  const [f, setF] = useState<EventForm>(initial);
  const [error, setError] = useState('');
  const heading = id ? '編輯新聞' : '新增新聞';
  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setF((prev) => ({ ...prev, [k]: v }));

  const save = () => {
    const r = normalizeEvent(f);
    if (!r.ok) return setError(r.error);
    setError('');
    onSave(r.value);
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
        <label className="field">
          <span>
            一句話摘要
            <Req />
          </span>
          <textarea style={{ height: 72 }} value={f.summary} onChange={(e) => set('summary', e.target.value)} placeholder="例如：民進黨北市議員增至 23 席，英系 7 席仍為最大派系" />
        </label>
        {/* 一則新聞只放在一個頁面，各頁面互不連動；放錯頁從這裡移走 */}
        <label className="field">
          <span>放在哪一頁</span>
          <select className="fac-select" value={f.owner} onChange={(e) => set('owner', e.target.value)}>
            {!f.owner && <option value="">（不放在任何頁）</option>}
            <optgroup label="派系頁">
              {factionOptions(people).map((name) => (
                <option key={name} value={`f:${name}`}>
                  {name}
                </option>
              ))}
            </optgroup>
            {groupByFaction(people).map(({ faction, tiers }) => (
              <optgroup key={faction ?? 'none'} label={`人物頁・${factionLook(faction).name}`}>
                {tiers
                  .flatMap((t) => t.list)
                  .map((p) => (
                    <option key={p.id} value={`p:${p.id}`}>
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <span className="field-hint">放錯頁可以在這裡改。同一篇新聞要放到別的頁面，請到那一頁另外新增，各自的摘要互不影響。</span>
        </label>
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
            刪除這則新聞
          </button>
        )}
      </form>
    </Sheet>
  );
}
