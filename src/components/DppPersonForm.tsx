import { useState } from 'react';
import { allTags, DPP_COLORS, factionLook, factionOptions, normalizePerson, splitList, TIER_OPTIONS, type DppPerson, type DppPersonInput, type PersonForm } from '../lib/dpp';
import { Sheet } from './Sheet';

interface Props {
  id: string | null; // null＝新增
  initial: PersonForm;
  people: DppPerson[];
  busy: boolean;
  onSave: (value: DppPersonInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}

/** 新增／編輯民進黨人物：姓名、職位、別名、派系、重要性（派系內）、標籤、背景、經歷 */
export function DppPersonForm({ id, initial, people, busy, onSave, onDelete, onClose }: Props) {
  const [f, setF] = useState<PersonForm>(initial);
  const [error, setError] = useState('');
  const set = <K extends keyof PersonForm>(k: K, v: PersonForm[K]) => setF((prev) => ({ ...prev, [k]: v }));
  /** 改派系＝使用者自己標的，不再算自動寫入 */
  const setFaction = (v: string) => setF((prev) => ({ ...prev, faction: v, factionAuto: prev.factionAuto && v.trim() === prev.faction.trim() }));
  const heading = id ? '編輯人物' : '新增人物';

  const current = splitList(f.tags);
  const suggestions = allTags(people)
    .filter((t) => !current.includes(t))
    .slice(0, 12);

  const save = () => {
    const r = normalizePerson(f, people, id);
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
        <label className="field">
          <span>
            姓名
            <span className="req" aria-hidden="true">
              *
            </span>
          </span>
          <input type="text" required value={f.name} onChange={(e) => set('name', e.target.value)} />
        </label>
        <div className="two-col">
          <label className="field">
            職位
            <input type="text" value={f.role} onChange={(e) => set('role', e.target.value)} />
          </label>
          <label className="field">
            別名
            <input type="text" value={f.aliases} onChange={(e) => set('aliases', e.target.value)} />
          </label>
        </div>
        <div className="field" role="group" aria-label="派系">
          <span>派系</span>
          <div className="chips">
            {[...factionOptions(people), ''].map((v) => {
              const look = factionLook(v || null);
              const on = f.faction.trim() === v;
              return (
                <button
                  key={v || 'none'}
                  type="button"
                  className="chip fac-faction-chip"
                  aria-pressed={on}
                  style={on ? { background: look.ink, borderColor: look.ink, color: DPP_COLORS.paper } : { borderColor: look.color }}
                  onClick={() => setFaction(v)}
                >
                  {look.name}
                </button>
              );
            })}
          </div>
          <input type="text" aria-label="其他派系" placeholder="其他派系：直接輸入名稱" value={f.faction} onChange={(e) => setFaction(e.target.value)} />
          {f.factionAuto ? (
            <div className="fac-auto-row">
              <span className="fac-auto-mark">自動</span>
              <span className="field-hint" style={{ flex: 1 }}>這個派系是 Claude 依網路資料寫入的，還沒經過你確認。改選派系，或按「確認」，就會變成你標的。</span>
              <button type="button" className="btn btn-outline-primary fac-auto-confirm" onClick={() => set('factionAuto', false)}>
                確認
              </button>
            </div>
          ) : (
            <span className="field-hint">人物頁會依派系分區，重要性在派系內分層</span>
          )}
        </div>
        <div className="field" role="group" aria-label="重要性">
          <span>重要性（派系內）</span>
          <div className="chips">
            {TIER_OPTIONS.map(([v, text]) => (
              <button key={v} type="button" className="chip" aria-pressed={f.tier === v} onClick={() => set('tier', v)}>
                {text}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          長期標籤
          <input type="text" value={f.tags} onChange={(e) => set('tags', e.target.value)} />
          <span className="field-hint">用頓號分隔，例如：北流、中常委</span>
        </label>
        {suggestions.length > 0 && (
          <div className="chips" aria-label="用過的標籤">
            {suggestions.map((t) => (
              <button key={t} type="button" className="chip fac-tag-chip" onClick={() => set('tags', [...current, t].join('、'))}>
                ＋{t}
              </button>
            ))}
          </div>
        )}
        <label className="field">
          背景文字
          <textarea style={{ height: 120 }} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        <label className="field">
          經歷
          <textarea style={{ height: 160 }} placeholder={'2024–｜總統\n2023–2024｜副總統'} value={f.career} onChange={(e) => set('career', e.target.value)} />
          <span className="field-hint">一行一筆：期間｜職位，新的在上面。期間可以寫 2024–（現任）或 ?–?（不確定）</span>
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {onDelete && (
          <button type="button" className="fac-text-btn btn-danger-text" style={{ alignSelf: 'flex-start' }} onClick={onDelete}>
            刪除這個人物
          </button>
        )}
      </form>
    </Sheet>
  );
}
