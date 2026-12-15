import { useState } from 'react';
import {
  allTags,
  CAMP_OPTIONS,
  TIER_OPTIONS,
  emptyTie,
  normalizePerson,
  normalizeTies,
  POLARITY_TEXT,
  splitList,
  type PersonForm,
  type TieDraft,
} from '../lib/factions';
import type { Person, PersonInput, Polarity, TieInput } from '../lib/types';
import { Close } from './Icons';
import { PersonPicker } from './PersonPicker';
import { Sheet } from './Sheet';

const POLS: Polarity[] = ['positive', 'negative', 'unclear'];

interface Props {
  id: string | null; // null＝新增
  initial: PersonForm;
  people: Person[];
  busy: boolean;
  onSave: (value: PersonInput, ties: TieInput[]) => void;
  onCreatePerson: (name: string) => Promise<string | null>;
  onDelete?: () => void;
  onClose: () => void;
}

/** 新增／編輯人物：姓名、別名、職位、重要性、陣營、背景（標籤＋文字）、經歷、長期關係 */
export function PersonFormSheet({ id, initial, people, busy, onSave, onCreatePerson, onDelete, onClose }: Props) {
  const [f, setF] = useState<PersonForm>(initial);
  const [error, setError] = useState('');
  const set = <K extends keyof PersonForm>(k: K, v: PersonForm[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const setTie = (i: number, patch: Partial<TieDraft>) => set('ties', f.ties.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const others = people.filter((p) => p.id !== id);
  const heading = id ? '編輯人物' : '新增人物';

  // 標籤建議：用過但這個人還沒有的
  const current = splitList(f.tags);
  const suggestions = allTags(people)
    .filter((t) => !current.includes(t))
    .slice(0, 12);

  const save = () => {
    const r = normalizePerson(f, people, id);
    if (!r.ok) return setError(r.error);
    const t = normalizeTies(f.ties, id);
    if (!t.ok) return setError(t.error);
    setError('');
    onSave(r.value, t.value);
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
        <div className="field" role="group" aria-label="重要性">
          <span>重要性</span>
          <div className="chips">
            {TIER_OPTIONS.map(([v, text]) => (
              <button key={v} type="button" className="chip" aria-pressed={f.tier === v} onClick={() => set('tier', v)}>
                {text}
              </button>
            ))}
          </div>
        </div>
        <div className="field" role="group" aria-label="陣營">
          <span>陣營</span>
          <div className="chips">
            {CAMP_OPTIONS.map(([v, text]) => (
              <button key={v} type="button" className="chip" aria-pressed={f.camp === v} onClick={() => set('camp', v)}>
                {text}
              </button>
            ))}
          </div>
          <span className="field-hint">「自動推估」依新聞與長期關係判斷；看法明確時再手動指定（手動設為某陣營的人，也會被當成該陣營的核心來推估別人）</span>
        </div>
        <label className="field">
          長期標籤
          <input type="text" value={f.tags} onChange={(e) => set('tags', e.target.value)} />
          <span className="field-hint">用頓號分隔，例如：某某辦公室出身、地方派系：某某</span>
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
          <textarea style={{ height: 160 }} placeholder={'2008–2016｜總統\n2005–2007｜國民黨主席'} value={f.career} onChange={(e) => set('career', e.target.value)} />
          <span className="field-hint">一行一筆：期間｜職位，新的在上面。期間可以寫 2024–（現任）或 ?–?（不確定）</span>
        </label>
        <div className="field" role="group" aria-label="長期關係">
          <span>長期關係</span>
          {f.ties.map((t, i) => (
            <div key={i} className="fac-rel-edit">
              <div className="fac-rel-row">
                <span className="fac-rel-label" aria-hidden="true">
                  ↔
                </span>
                <PersonPicker label="和誰" people={others} value={t.to} onChange={(v) => setTie(i, { to: v })} onCreate={onCreatePerson} placeholder="和誰" />
                <button type="button" className="fac-rel-remove" aria-label="刪除這一筆" onClick={() => set('ties', f.ties.filter((_, j) => j !== i))}>
                  <Close />
                </button>
              </div>
              <div className="chips">
                {POLS.map((p) => (
                  <button key={p} type="button" className={`chip pol-chip-${p}`} aria-pressed={t.polarity === p} onClick={() => setTie(i, { polarity: p })}>
                    {POLARITY_TEXT[p]}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label="關係"
                placeholder="關係，例如 夫妻、前副市長、盧媽三子"
                value={t.detail}
                onChange={(e) => setTie(i, { detail: e.target.value })}
              />
            </div>
          ))}
          <button type="button" className="fac-add-rel" onClick={() => set('ties', [...f.ties, emptyTie()])}>
            ＋ 加一筆長期關係
          </button>
          <span className="field-hint">不靠單則新聞的關係，例如師徒、親屬、舊部屬。關係圖不論選哪段期間都會納入。</span>
        </div>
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
