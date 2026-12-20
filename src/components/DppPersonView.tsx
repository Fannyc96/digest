import { useMemo } from 'react';
import { DPP_COLORS, factionLook, personEvents, tierOf, TIER_NAMES, type DppEvent, type DppPerson } from '../lib/dpp';
import { DppEventItem } from './DppEventItem';
import { ChevronLeft } from './Icons';

interface Props {
  person: DppPerson;
  peopleById: Map<string, DppPerson>;
  events: DppEvent[];
  onBack: () => void;
  onEditPerson: () => void;
  onEditEvent: (id: string) => void;
  onOpenFaction: (faction: string | null) => void;
}

/** 民進黨人物頁：派系、背景、經歷、這個人頁面上的新聞 */
export function DppPersonView({ person, peopleById, events, onBack, onEditPerson, onEditEvent, onOpenFaction }: Props) {
  const mine = useMemo(() => personEvents(events, person.id), [events, person.id]);
  const faction = factionLook(person.faction);
  const career = person.career ?? [];

  return (
    <div className="fac-layer">
      <div className="review-scroll">
        <div className="fac-content">
          <div>
            <h1 className="fac-person-name">
              {person.name}
              <span className={`fac-tier fac-tier-${tierOf(person)}`}>{TIER_NAMES[tierOf(person)]}</span>
            </h1>
            <p className="fac-camp-line">
              派系：
              <button
                type="button"
                className="fac-faction-badge"
                style={{ background: person.faction ? faction.ink : DPP_COLORS.paper, color: person.faction ? DPP_COLORS.paper : DPP_COLORS.none.ink, borderColor: faction.ink }}
                onClick={() => onOpenFaction(person.faction || null)}
              >
                {faction.name} ›
              </button>
              {faction.lai && <span className="fac-lai">{faction.lai}</span>}
              {person.faction_auto && (
                <span className="fac-muted" style={{ marginLeft: 6 }}>
                  <span className="fac-auto-mark">自動</span> Claude 依網路資料寫入，尚未確認
                </span>
              )}
            </p>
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

          <h2 className="fac-section-title">新聞（{mine.length}）</h2>
          {mine.length === 0 && <p className="fac-muted">還沒有新聞，按右下角＋新增</p>}
          {mine.map((e) => (
            <DppEventItem key={e.id} event={e} peopleById={peopleById} onEdit={() => onEditEvent(e.id)} />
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
