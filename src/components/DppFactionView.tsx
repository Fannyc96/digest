import { useMemo, type ReactNode } from 'react';
import { factionEvents, factionLook, groupByFaction, TIER_NAMES, type DppEvent, type DppPerson } from '../lib/dpp';
import { DppEventItem } from './DppEventItem';
import { ChevronLeft } from './Icons';

interface Props {
  /** 派系名稱；null＝無派系／不明 */
  faction: string | null;
  people: DppPerson[];
  peopleById: Map<string, DppPerson>;
  events: DppEvent[];
  /** 人物卡（和人物表同一種） */
  renderCard: (p: DppPerson, opts: { dragging: boolean; onClick: () => void }) => ReactNode;
  onBack: () => void;
  onOpenPerson: (id: string) => void;
  onEditEvent: (id: string) => void;
}

/** 派系頁：這個派系頁面上的新聞＋成員（依層級） */
export function DppFactionView({ faction, people, peopleById, events, renderCard, onBack, onOpenPerson, onEditEvent }: Props) {
  const look = factionLook(faction);
  const members = useMemo(() => groupByFaction(people.filter((p) => (p.faction || null) === faction))[0], [people, faction]);
  const news = useMemo(() => (faction ? factionEvents(events, faction) : []), [events, faction]);

  return (
    <div className="fac-layer">
      <div className="review-scroll">
        <div className="fac-content">
          <h1 className="fac-faction-page-title" style={{ color: look.ink, borderBottomColor: look.color }}>
            <span className="fac-faction-dot" style={{ background: look.color }} aria-hidden="true" />
            {look.name}
            {look.lai && <span className="fac-lai">{look.lai}</span>}
          </h1>

          {faction && (
            <>
              <h2 className="fac-section-title">派系新聞（{news.length}）</h2>
              {news.length === 0 && <p className="fac-muted">還沒有新聞，按右下角＋新增</p>}
              {news.map((e) => (
                <DppEventItem key={e.id} event={e} peopleById={peopleById} onEdit={() => onEditEvent(e.id)} />
              ))}
            </>
          )}

          <h2 className="fac-section-title">成員（{members?.count ?? 0}）</h2>
          {!members && <p className="fac-muted">還沒有成員</p>}
          {members?.tiers.map(({ tier, list }) => (
            <section key={tier} className="fac-tier-section" aria-label={TIER_NAMES[tier]}>
              <h3 className="fac-subtier-title">
                {TIER_NAMES[tier]}（{list.length}）
              </h3>
              <div className="fac-pcards dpp-pcards">
                {list.map((p) => (
                  <div key={p.id} className="fac-pcard-slot">
                    {renderCard(p, { dragging: false, onClick: () => onOpenPerson(p.id) })}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <div className="review-bar">
        <button className="icon-btn" aria-label="返回" onClick={onBack}>
          <ChevronLeft size={22} />
        </button>
        <h1 style={{ flex: 1 }}>{look.name}</h1>
      </div>
    </div>
  );
}
