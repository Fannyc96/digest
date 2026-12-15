import { Fragment } from 'react';
import { groupRelations, POLARITY_TEXT } from '../lib/factions';
import { parseDate, ymd } from '../lib/dates';
import type { FacEvent, Person, Relation } from '../lib/types';

interface Props {
  event: FacEvent;
  relations: Relation[]; // 這個事件的關係
  peopleById: Map<string, Person>;
  onEdit: () => void;
  onOpenPerson?: (id: string) => void;
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** 派系事件的一張卡：日期、摘要（國民黨＝每筆誰 → 對象，依傾向上色；民進黨＝一句話＋相關人物）、備註、新聞來源 */
export function FacEventItem({ event, relations, peopleById, onEdit, onOpenPerson }: Props) {
  const name = (id: string) => peopleById.get(id)?.name ?? '（已刪除）';
  const who = (id: string) =>
    onOpenPerson ? (
      <button type="button" className="fac-name-link" onClick={() => onOpenPerson(id)}>
        {name(id)}
      </button>
    ) : (
      name(id)
    );
  const names = (ids: string[]) =>
    ids.map((id, i) => (
      <Fragment key={id}>
        {i > 0 && '、'}
        {who(id)}
      </Fragment>
    ));

  return (
    <article className="fac-event">
      <div className="fac-event-head">
        <span className="fac-event-date">{ymd(parseDate(event.event_date))}</span>
        <button type="button" className="fac-text-btn" onClick={onEdit}>
          編輯
        </button>
      </div>
      <ul className="fac-rels">
        {groupRelations(relations).map((g) => (
          <li key={g.ids[0]} className="fac-rel">
            {g.to.length > 0 && <span className={`fac-pol pol-${g.polarity}`}>{POLARITY_TEXT[g.polarity]}</span>}
            <span className="fac-rel-text">
              <b>{names(g.from)}</b>
              {g.to.length > 0 && (
                <>
                  {' → '}
                  <b>{names(g.to)}</b>
                </>
              )}
              {g.detail && <span className="fac-rel-detail">{g.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
      {event.note && <p className="fac-event-note">{event.note}</p>}
      <a className="fac-source" href={event.source_url} target="_blank" rel="noopener noreferrer">
        {host(event.source_url)}
      </a>
    </article>
  );
}
