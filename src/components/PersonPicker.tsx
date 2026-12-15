import { useState } from 'react';
import { searchPeople } from '../lib/factions';
import type { Person } from '../lib/types';
import { Close } from './Icons';

interface Props {
  label: string;
  people: Person[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** 找不到時直接新增人物（只填姓名），回傳新 id */
  onCreate: (name: string) => Promise<string | null>;
  placeholder?: string;
}

/** 選多位人物：已選的顯示成可移除的名字，下面輸入文字繼續加；找不到可直接新增 */
export function PersonPicker({ label, people, value, onChange, onCreate, placeholder = '輸入姓名或別名' }: Props) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? '（已刪除的人物）';

  const name = q.trim();
  const matches = name
    ? searchPeople(people, name)
        .filter((p) => !value.includes(p.id))
        .slice(0, 6)
    : [];
  const exact = people.some((p) => p.name === name || p.aliases.includes(name));

  const add = (id: string) => {
    setQ('');
    if (!value.includes(id)) onChange([...value, id]);
  };
  const create = async () => {
    setCreating(true);
    const id = await onCreate(name);
    setCreating(false);
    if (id) add(id);
  };

  return (
    <div className="fac-picker">
      {value.length > 0 && (
        <div className="fac-picked-list">
          {value.map((id) => (
            <span key={id} className="fac-picked">
              {nameOf(id)}
              <button type="button" aria-label={`從${label}移除${nameOf(id)}`} onClick={() => onChange(value.filter((x) => x !== id))}>
                <Close />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        type="text"
        aria-label={label}
        placeholder={value.length ? '再加一位' : placeholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {name && (
        <div className="fac-picker-list">
          {matches.map((p) => (
            <button key={p.id} type="button" onClick={() => add(p.id)}>
              {p.name}
              {p.role && <span className="fac-muted">{p.role}</span>}
            </button>
          ))}
          {!exact && (
            <button type="button" className="fac-picker-new" disabled={creating} onClick={() => void create()}>
              {creating ? '新增中…' : `＋ 新增人物「${name}」`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
