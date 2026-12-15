import { useMemo } from 'react';
import { CAMPS, eventsOf, tierOf, TIER_NAMES, TIE_WEIGHT, POLARITY_TEXT, stancesOf, stanceText, tiesOf } from '../lib/factions';
import type { FacEvent, Person, Relation, Tie } from '../lib/types';
import { FacEventItem } from './FacEventItem';
import { ChevronLeft } from './Icons';

interface Props {
  person: Person;
  people: Person[];
  peopleById: Map<string, Person>;
  events: FacEvent[];
  relations: Relation[];
  ties: Tie[];
  onBack: () => void;
  onEditPerson: () => void;
  onEditEvent: (id: string) => void;
  onOpenPerson: (id: string) => void;
}

/** 人物頁：背景（標籤＋文字）、經歷、相關事件。人物之間的整體關係看「關係圖」 */
export function PersonView({ person, people, peopleById, events, relations, ties, onBack, onEditPerson, onEditEvent, onOpenPerson }: Props) {
  const mine = useMemo(() => eventsOf(person.id, events, relations), [person.id, events, relations]);
  const relsByEvent = useMemo(() => {
    const m = new Map<string, Relation[]>();
    for (const r of relations) m.set(r.event_id, [...(m.get(r.event_id) ?? []), r]);
    return m;
  }, [relations]);
  const career = person.career ?? [];
  const camp = useMemo(() => stancesOf(people, events, relations, ties).get(person.id), [people, events, relations, ties, person.id]);
  const myTies = useMemo(() => tiesOf(person.id, ties), [person.id, ties]);
  const scoreText = camp
    ? CAMPS.map((c) => `${c.leader} 正 ${camp.scores[c.id].pos}／負 ${camp.scores[c.id].neg}`).join('；')
    : '';

  return (
    <div className="fac-layer">
      <div className="review-scroll">
        <div className="fac-content">
          <div>
            <h1 className="fac-person-name">
              {person.name}
              <span className={`fac-tier fac-tier-${tierOf(person)}`}>{TIER_NAMES[tierOf(person)]}</span>
            </h1>
            {camp && (
              <p className="fac-camp-line">
                陣營：<b>{stanceText(camp.stance)}</b>
                <span className="fac-muted">（{camp.manual ? '手動指定' : '依資料推估'}）</span>
              </p>
            )}
            {camp && !camp.manual && (
              <p className="fac-muted" style={{ margin: '2px 0 0', fontSize: 12 }}>
                和兩陣營的互動：{scoreText}（長期關係算 {TIE_WEIGHT} 次）
              </p>
            )}
            <p className="fac-muted" style={{ margin: '4px 0 0' }}>
              {[person.role, person.aliases.length ? `別名：${person.aliases.join('、')}` : ''].filter(Boolean).join('｜') || '尚未填職位'}
            </p>
          </div>

          <section className="fac-card">
            <div className="fac-card-head">
              <h2>背景</h2>
              <button type="button" className="fac-text-btn" onClick={onEditPerson}>
                編輯
              </button>
            </div>
            {person.tags.length > 0 ? (
              <div className="fac-tags">
                {person.tags.map((t) => (
                  <span key={t} className="fac-tag">
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <span className="fac-muted">尚無標籤</span>
            )}
            <p className="fac-note">{person.note || <span className="fac-muted">尚未填寫背景</span>}</p>
          </section>

          <section className="fac-card">
            <div className="fac-card-head">
              <h2>經歷</h2>
              <button type="button" className="fac-text-btn" onClick={onEditPerson}>
                編輯
              </button>
            </div>
            {career.length === 0 ? (
              <span className="fac-muted">尚未填寫經歷</span>
            ) : (
              <ul className="fac-career">
                {career.map((c, i) => (
                  <li key={i}>
                    <span className="fac-career-period">{c.period || '—'}</span>
                    <span>{c.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="fac-card">
            <div className="fac-card-head">
              <h2>長期關係</h2>
              <button type="button" className="fac-text-btn" onClick={onEditPerson}>
                編輯
              </button>
            </div>
            {myTies.length === 0 ? (
              <span className="fac-muted">尚無長期關係（師徒、親屬、舊部屬等）</span>
            ) : (
              <ul className="fac-rels">
                {myTies.map((t, i) => (
                  <li key={i} className="fac-rel">
                    <span className={`fac-pol pol-${t.polarity}`}>{POLARITY_TEXT[t.polarity]}</span>
                    <span className="fac-rel-text">
                      <b>
                        {t.to.map((pid, j) => (
                          <span key={pid}>
                            {j > 0 && '、'}
                            <button type="button" className="fac-name-link" onClick={() => onOpenPerson(pid)}>
                              {peopleById.get(pid)?.name ?? '（已刪除）'}
                            </button>
                          </span>
                        ))}
                      </b>
                      {t.detail && <span className="fac-rel-detail">{t.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <h2 className="fac-section-title">相關事件（{mine.length}）</h2>
          {mine.length === 0 && <p className="fac-muted">還沒有事件，按右下角＋新增</p>}
          {mine.map((e) => (
            <FacEventItem
              key={e.id}
              event={e}
              relations={relsByEvent.get(e.id) ?? []}
              peopleById={peopleById}
              onEdit={() => onEditEvent(e.id)}
              onOpenPerson={(id) => id !== person.id && onOpenPerson(id)}
            />
          ))}
        </div>
      </div>
      <div className="review-bar">
        <button className="icon-btn" aria-label="返回" onClick={onBack}>
          <ChevronLeft size={22} />
        </button>
        <h1 style={{ flex: 1 }}>{person.name}</h1>
        <button className="btn btn-outline-primary fac-bar-btn" onClick={onEditPerson}>
          編輯人物
        </button>
      </div>
    </div>
  );
}
