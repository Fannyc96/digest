import { factionLook, type DppEvent, type DppPerson } from '../lib/dpp';
import { parseDate, ymd } from '../lib/dates';

interface Props {
  event: DppEvent;
  peopleById: Map<string, DppPerson>;
  onEdit: () => void;
  /** 標出放在哪一頁（事件列表用；派系頁、人物頁不用） */
  showOwner?: boolean;
  onOpenPerson?: (id: string) => void;
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** 民進黨新聞的一張卡：日期、一句話摘要、備註、新聞來源 */
export function DppEventItem({ event, peopleById, onEdit, showOwner = false, onOpenPerson }: Props) {
  const look = event.faction ? factionLook(event.faction) : null;
  const person = event.person_id ? peopleById.get(event.person_id) : undefined;
  return (
    <article className="fac-event">
      <div className="fac-event-head">
        <span className="fac-event-date">{ymd(parseDate(event.event_date))}</span>
        <button type="button" className="fac-text-btn" onClick={onEdit}>
          編輯
        </button>
      </div>
      <p className="fac-event-summary">{event.summary}</p>
      {showOwner && (look || event.person_id) && (
        <div className="fac-event-factions">
          {look && (
            <span className="fac-event-faction" style={{ color: look.ink, borderColor: look.color }}>
              {look.name}
            </span>
          )}
          {event.person_id && (
            <span className="fac-event-faction fac-event-owner">
              {onOpenPerson && person ? (
                <button type="button" className="fac-name-link" onClick={() => onOpenPerson(person.id)}>
                  {person.name}
                </button>
              ) : (
                (person?.name ?? '（已刪除）')
              )}
            </span>
          )}
        </div>
      )}
      {event.note && <p className="fac-event-note">{event.note}</p>}
      <a className="fac-source" href={event.source_url} target="_blank" rel="noopener noreferrer">
        {host(event.source_url)}
      </a>
    </article>
  );
}
