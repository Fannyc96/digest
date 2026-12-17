import { Suspense, lazy, useMemo, useState } from 'react';
import { useFactions } from '../hooks/useFactions';
import { createPerson, deleteFacEvent, deletePerson, saveFacEvent, saveTies, setPersonOrder, movePersonTier, updatePerson } from '../lib/api';
import { PersonCardGrid, type CardGroup } from './PersonCardGrid';
import { parseDate, ymd } from '../lib/dates';
import {
  activityOf,
  allTags,
  emptyEventForm,
  emptyPersonForm,
  eventFormOf,
  eventText,
  normalizePerson,
  personFormOf,
  searchPeople,
  sortPeople,
  stancesOf,
  stanceShort,
  CAMPS,
  type Stance,
  tierOf,
  TIER_NAMES,
  TIERS,
  autoTier,
  type Tier,
  type EventForm,
  type PersonForm,
} from '../lib/factions';
import type { FacEventInput, Person, PersonInput, Relation, RelationInput, TieInput } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';
import { FacEventFormSheet } from './FacEventFormSheet';
import { FacEventItem } from './FacEventItem';
import { Dots, Plus, SearchIcon } from './Icons';
import { NavMenu, type NavTab } from './NavMenu';
import { PersonFormSheet } from './PersonFormSheet';
import { PersonView } from './PersonView';

// 關係圖用到 Cytoscape（較大），點進分頁才載入
const RelationGraph = lazy(() => import('./RelationGraph').then((m) => ({ default: m.RelationGraph })));

interface Props {
  today: string;
  /** 右下角 ⋯ 選單切換頁面 */
  onGo: (tab: NavTab) => void;
  flash: (msg: string, ms?: number) => void;
}

type View = 'people' | 'events' | 'graph';
type Confirm = { kind: 'person' | 'event'; id: string; label: string };

/** 人物卡的配色（整張卡底色＋陣營標籤），依陣營與核心／偏向 */
function cardLook(s: Stance): { bg: string; chip: { background: string; color: string; border: string } } {
  if (s.kind === 'core' || s.kind === 'lean') {
    const c = CAMPS.find((x) => x.id === s.camp)!;
    return s.kind === 'core'
      ? { bg: c.tint, chip: { background: c.ink, color: '#fff', border: `1px solid ${c.ink}` } }
      : { bg: c.paleTint, chip: { background: '#fff', color: c.ink, border: `1.5px solid ${c.ink}` } };
  }
  if (s.kind === 'swing') return { bg: '#EDF3F4', chip: { background: '#E1EBEC', color: '#3a5457', border: '1px solid var(--primary)' } };
  return { bg: '#fff', chip: { background: '#F3F4F5', color: '#656765', border: '1px dashed #A8AAA6' } };
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 國民黨派系分頁：人物列表／事件列表／關係圖 → 人物頁；新增、編輯人物與事件。民進黨是另一個分頁（DppPage），兩邊完全分開 */
export function FactionPage({ today, onGo, flash }: Props) {
  const [navOpen, setNavOpen] = useState(false);
  const { people, events, relations, ties, loading, error, reload } = useFactions();
  const [view, setView] = useState<View>('people');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  /** 人物頁的瀏覽紀錄（點人物名字可以一路點下去，返回一層一層回來） */
  const [stack, setStack] = useState<string[]>([]);
  const [personForm, setPersonForm] = useState<{ id: string | null; initial: PersonForm } | null>(null);
  const [eventForm, setEventForm] = useState<{ id: string | null; initial: EventForm } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const activity = useMemo(() => activityOf(events, relations), [events, relations]);
  const tags = useMemo(() => allTags(people), [people]);
  const stances = useMemo(() => stancesOf(people, events, relations, ties), [people, events, relations, ties]);
  const relsByEvent = useMemo(() => {
    const m = new Map<string, Relation[]>();
    for (const r of relations) m.set(r.event_id, [...(m.get(r.event_id) ?? []), r]);
    return m;
  }, [relations]);

  const shownPeople = useMemo(() => {
    const found = searchPeople(people, query)
      .filter((p) => !tag || p.tags.includes(tag));
    return sortPeople(found, activity);
  }, [people, query, tag, activity]);

  const shownEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    const ids = new Set(searchPeople(people, q).map((p) => p.id));
    return events.filter((e) => {
      const rs = relsByEvent.get(e.id) ?? [];
      return (
        (e.note ?? '').toLowerCase().includes(q) ||
        rs.some((r) => (r.detail ?? '').toLowerCase().includes(q) || ids.has(r.from_person) || (r.to_person && ids.has(r.to_person)))
      );
    });
  }, [events, people, query, relsByEvent]);

  const current = stack.length ? peopleById.get(stack[stack.length - 1]) : undefined;

  const run = async (work: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await work();
      await reload();
      flash(ok);
      return true;
    } catch (e) {
      flash(`操作失敗：${errText(e)}`, 4000);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const savePerson = async (value: PersonInput, personTies: TieInput[]) => {
    if (!personForm) return;
    const id = personForm.id;
    const ok = await run(async () => {
      let pid = id;
      if (pid) await updatePerson(pid, value);
      else pid = await createPerson(value);
      await saveTies(pid, personTies);
    }, id ? '已更新人物' : '已新增人物');
    if (ok) setPersonForm(null);
  };

  /** 事件表單裡直接新增人物（只有姓名） */
  const quickCreate = async (name: string): Promise<string | null> => {
    const r = normalizePerson(emptyPersonForm(name), people);
    if (!r.ok) {
      flash(r.error, 3000);
      return null;
    }
    try {
      const id = await createPerson(r.value);
      await reload();
      flash(`已新增人物「${r.value.name}」`);
      return id;
    } catch (e) {
      flash(`新增失敗：${errText(e)}`, 4000);
      return null;
    }
  };

  const saveEvent = async (event: FacEventInput, rels: RelationInput[]) => {
    if (!eventForm) return;
    const id = eventForm.id;
    const ok = await run(() => saveFacEvent(id, event, rels), id ? '已更新事件' : '已新增事件');
    if (ok) setEventForm(null);
  };

  const doDelete = async () => {
    if (!confirm) return;
    const c = confirm;
    const ok = await run(() => (c.kind === 'person' ? deletePerson(c.id) : deleteFacEvent(c.id)), '已刪除');
    if (!ok) return;
    setConfirm(null);
    if (c.kind === 'person') {
      setPersonForm(null);
      setStack((s) => s.filter((id) => id !== c.id));
    } else setEventForm(null);
  };

  const openPerson = (id: string) => setStack((s) => [...s, id]);
  const eventLabel = (id: string) => {
    const e = events.find((x) => x.id === id);
    const text = eventText(relsByEvent.get(id) ?? [], (pid) => peopleById.get(pid)?.name ?? '？');
    return `${e ? ymd(parseDate(e.event_date)) + ' ' : ''}${text}`;
  };
  const editEvent = (id: string) => {
    const e = events.find((x) => x.id === id);
    if (e) setEventForm({ id, initial: eventFormOf(e, relations) });
  };
  const newEvent = () => {
    const f = emptyEventForm(today);
    // 在人物頁按＋：預設「誰」是這個人
    if (current) f.relations = [{ ...f.relations[0], from: [current.id] }];
    setEventForm({ id: null, initial: f });
  };

  /** 人物卡：整張卡淡底色＋右上角陣營標籤（核心＝實心、偏向＝空心、游離＝主色、未表態＝虛線） */
  const personCard = (p: Person, { onClick }: { dragging: boolean; onClick: () => void }) => {
    const s = stances.get(p.id)?.stance ?? { kind: 'none' as const };
    const { bg, chip } = cardLook(s);
    const chipText = stanceShort(s);
    return (
      <button type="button" className="fac-pcard" style={{ background: bg }} onClick={onClick}>
        <span className="fac-pcard-chip" style={chip}>
          {chipText}
        </span>
        <span className="fac-pcard-name">{p.name}</span>
        <span className="fac-pcard-role">{p.role || '—'}</span>
        <span className="fac-pcard-tags">
          {p.tags.map((t) => (
            <span key={t} className="fac-tag">
              {t}
            </span>
          ))}
        </span>
      </button>
    );
  };
  // 搜尋或篩選標籤時只看得到部分人，不能拖曳排序（不然會把看不到的人排亂）
  const canReorder = !query.trim() && !tag;
  const reorder = (ids: string[]) => void run(() => setPersonOrder(ids), '已更新排序');
  /** 拖到另一層：group key 是層級 '1'／'2'／'3' */
  const moveTier = (id: string, toGroup: string, ids: string[]) => {
    const t = Number(toGroup.split(':').pop()) as Tier;
    const p = peopleById.get(id);
    // 拖到第三、四層：剛好是依職位自動分到的那層就存 null（之後職位變了會自動跟著變）
    const tier = (t === 3 || t === 4) && p && autoTier(p) === t ? null : t;
    void run(() => movePersonTier(id, tier, ids), `${p?.name ?? ''} 已移到${TIER_NAMES[t]}`);
  };
  const resetOrder = (ids: string[]) => void run(() => setPersonOrder(ids, true), '已重設為預設排序');
  // 三層都給（空的層只在拖曳中出現，讓人可以拖進去）
  const tierHead = (t: Tier, list: Person[], sub = false) => {
    const Title = sub ? 'h3' : 'h2';
    return (
      <div className="fac-tier-head">
        <Title className={sub ? 'fac-subtier-title' : 'fac-section-title'}>
          {TIER_NAMES[t]}（{list.length}）
        </Title>
        {list.length > 0 && resetBtn(list)}
      </div>
    );
  };
  // 每一層都有重設按鈕；沒有手動排序時按不了
  const resetBtn = (list: Person[]) =>
    canReorder && (
      <button
        type="button"
        className="fac-text-btn"
        disabled={busy || !list.some((p) => p.sort_order !== null)}
        onClick={() => resetOrder(list.map((p) => p.id))}
      >
        重設排序
      </button>
    );
  const tierGroups: CardGroup[] = TIERS.map((t) => {
    const list = shownPeople.filter((p) => tierOf(p) === t);
    return { key: String(t), people: list, head: tierHead(t, list) };
  });

  return (
    <div className="fac-layer">
      <div className="review-scroll">
        <div className="fac-content">
          <div className="fac-seg" role="tablist" aria-label="列表">
            <button role="tab" aria-selected={view === 'people'} onClick={() => setView('people')}>
              人物（{people.length}）
            </button>
            <button role="tab" aria-selected={view === 'events'} onClick={() => setView('events')}>
              事件（{events.length}）
            </button>
            <button role="tab" aria-selected={view === 'graph'} onClick={() => setView('graph')}>
              關係圖
            </button>
          </div>
          {view === 'graph' && (
            <Suspense fallback={<p className="fac-muted">載入關係圖…</p>}>
              <RelationGraph people={people} events={events} relations={relations} ties={ties} today={today} onOpenPerson={openPerson} />
            </Suspense>
          )}
          {view !== 'graph' && (
            <label className="fac-search">
              <SearchIcon />
              <input
                type="search"
                aria-label="搜尋"
                placeholder={view === 'people' ? '搜尋姓名、別名、職位、標籤' : '搜尋人物、細節、備註'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}

          {view === 'people' && tags.length > 0 && (
            <div className="chips fac-tag-filter" role="group" aria-label="依標籤篩選">
              {tags.map((t) => (
                <button key={t} type="button" className="chip" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                  {t}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div role="alert" className="fac-card">
              <p style={{ margin: 0 }}>讀取失敗：{error}</p>
              <p className="fac-muted" style={{ margin: 0 }}>
                第一次使用要先在 Supabase 執行 supabase/factions.sql。
              </p>
              <button className="btn" style={{ height: 40 }} onClick={() => void reload()}>
                重試
              </button>
            </div>
          )}
          {loading && people.length === 0 && !error && <p className="fac-muted">載入中…</p>}

          {view === 'people' && !loading && !error && shownPeople.length === 0 && (
            <p className="fac-muted">{people.length ? '沒有符合的人物' : '還沒有人物：按下方「新增人物」，或新增事件時直接輸入姓名'}</p>
          )}
          {view === 'people' && shownPeople.length > 0 && (
            <PersonCardGrid
              groups={tierGroups}
              reorderable={canReorder}
              renderCard={personCard}
              onOpen={openPerson}
              onReorder={reorder}
              onMove={moveTier}
            />
          )}
          {view === 'people' && canReorder && shownPeople.length > 1 && (
            <p className="fac-muted" style={{ margin: 0, fontSize: 12 }}>
              長按卡片可以拖曳排序，也可以拖到另一層；預設依職位位階，同職位的人排在一起。
            </p>
          )}

          {view === 'events' && !loading && !error && shownEvents.length === 0 && (
            <p className="fac-muted">{events.length ? '沒有符合的事件' : '還沒有事件，按右下角＋新增'}</p>
          )}
          {view === 'events' &&
            shownEvents.map((e) => (
              <FacEventItem
                key={e.id}
                event={e}
                relations={relsByEvent.get(e.id) ?? []}
                peopleById={peopleById}
                onEdit={() => editEvent(e.id)}
                onOpenPerson={openPerson}
              />
            ))}
        </div>
      </div>
      <div className="review-bar">
        <h1 style={{ flex: 1 }}>國民黨派系</h1>
        <button
          className="btn btn-outline-primary fac-bar-btn"
          onClick={() => setPersonForm({ id: null, initial: emptyPersonForm('') })}
        >
          新增人物
        </button>
        <button className="icon-btn" aria-label="切換頁面" aria-expanded={navOpen} onClick={() => setNavOpen((v) => !v)}>
          <Dots />
        </button>
      </div>
      {navOpen && <NavMenu current="factions" onGo={onGo} onClose={() => setNavOpen(false)} />}

      {current && (
        <PersonView
          key={current.id}
          person={current}
          people={people}
          peopleById={peopleById}
          events={events}
          relations={relations}
          ties={ties}
          onBack={() => setStack((s) => s.slice(0, -1))}
          onEditPerson={() => setPersonForm({ id: current.id, initial: personFormOf(current, ties) })}
          onEditEvent={editEvent}
          onOpenPerson={openPerson}
        />
      )}

      <button className="fab" aria-label="新增事件" onClick={newEvent}>
        <Plus />
      </button>

      {personForm && (
        <PersonFormSheet
          id={personForm.id}
          initial={personForm.initial}
          people={people}
          busy={busy}
          onSave={(v, t) => void savePerson(v, t)}
          onCreatePerson={quickCreate}
          onDelete={personForm.id ? () => setConfirm({ kind: 'person', id: personForm.id!, label: personForm.initial.name }) : undefined}
          onClose={() => setPersonForm(null)}
        />
      )}
      {eventForm && (
        <FacEventFormSheet
          id={eventForm.id}
          initial={eventForm.initial}
          people={people}
          busy={busy}
          onSave={(ev, rels) => void saveEvent(ev, rels)}
          onCreatePerson={quickCreate}
          onDelete={eventForm.id ? () => setConfirm({ kind: 'event', id: eventForm.id!, label: eventLabel(eventForm.id!) }) : undefined}
          onClose={() => setEventForm(null)}
        />
      )}
      {confirm && (
        <ConfirmDialog
          message={
            confirm.kind === 'person'
              ? `確定要刪除「${confirm.label}」嗎？牽涉此人的關係也會一起刪除。`
              : `確定要刪除這則事件嗎？\n${confirm.label}`
          }
          confirmText="刪除"
          busy={busy}
          onConfirm={() => void doDelete()}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
