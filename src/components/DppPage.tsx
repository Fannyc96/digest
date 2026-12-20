import { useMemo, useState } from 'react';
import { useDpp } from '../hooks/useDpp';
import {
  createDppPerson,
  deleteDppEvent,
  deleteDppPerson,
  moveDppPersonTier,
  saveDppEvent,
  setDppPersonOrder,
  updateDppPerson,
} from '../lib/api';
import { parseDate, ymd } from '../lib/dates';
import {
  allTags,
  autoTier,
  emptyEventForm,
  emptyPersonForm,
  eventFormOf,
  factionLook,
  DPP_COLORS,
  groupByFaction,
  personFormOf,
  searchPeople,
  sortPeople,
  TIER_NAMES,
  TIERS,
  type DppEventInput,
  type DppPerson,
  type DppPersonInput,
  type EventForm,
  type PersonForm,
  type Tier,
} from '../lib/dpp';
import { ConfirmDialog } from './ConfirmDialog';
import { DppCardGrid } from './DppCardGrid';
import { DppEventForm } from './DppEventForm';
import { DppFactionView } from './DppFactionView';
import { DppPersonForm } from './DppPersonForm';
import { DppPersonView } from './DppPersonView';
import { Dots, Plus, SearchIcon } from './Icons';
import { NavMenu, type NavTab } from './NavMenu';

interface Props {
  today: string;
  /** 右下角 ⋯ 選單切換頁面 */
  onGo: (tab: NavTab) => void;
  flash: (msg: string, ms?: number) => void;
}

type Confirm = { kind: 'person' | 'event'; id: string; label: string };

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * 民進黨派系分頁：人物表（依派系分區、派系內分層）→ 派系頁、人物頁（新聞在這兩種頁面上）。
 * 資料表 dpp_*，和國民黨的派系分頁完全分開。新聞一律從派系頁或人物頁新增，一則只放一個頁面。
 */
export function DppPage({ today, onGo, flash }: Props) {
  const [navOpen, setNavOpen] = useState(false);
  const { people, events, loading, error, reload } = useDpp();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  /** 只看某一派系（undefined＝全部，null＝無派系） */
  const [factionFilter, setFactionFilter] = useState<string | null | undefined>(undefined);
  /** 開著的派系頁（undefined＝沒開，null＝無派系） */
  const [openFaction, setOpenFaction] = useState<string | null | undefined>(undefined);
  /** 人物頁的瀏覽紀錄 */
  const [stack, setStack] = useState<string[]>([]);
  const [personForm, setPersonForm] = useState<{ id: string | null; initial: PersonForm } | null>(null);
  const [eventForm, setEventForm] = useState<{ id: string | null; initial: EventForm } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const tags = useMemo(() => allTags(people), [people]);
  const shownPeople = useMemo(() => {
    const found = searchPeople(people, query)
      .filter((p) => !tag || p.tags.includes(tag))
      .filter((p) => factionFilter === undefined || (p.faction || null) === factionFilter);
    return sortPeople(found);
  }, [people, query, tag, factionFilter]);
  const allFactions = useMemo(() => groupByFaction(people), [people]);
  const factionSections = useMemo(() => groupByFaction(shownPeople), [shownPeople]);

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

  const savePerson = async (value: DppPersonInput) => {
    if (!personForm) return;
    const id = personForm.id;
    const ok = await run(async () => {
      if (id) await updateDppPerson(id, value);
      else await createDppPerson(value);
    }, id ? '已更新人物' : '已新增人物');
    if (ok) setPersonForm(null);
  };

  const saveEvent = async (value: DppEventInput) => {
    if (!eventForm) return;
    const id = eventForm.id;
    const ok = await run(() => saveDppEvent(id, value), id ? '已更新新聞' : '已新增新聞');
    if (ok) setEventForm(null);
  };

  const doDelete = async () => {
    if (!confirm) return;
    const c = confirm;
    const ok = await run(() => (c.kind === 'person' ? deleteDppPerson(c.id) : deleteDppEvent(c.id)), '已刪除');
    if (!ok) return;
    setConfirm(null);
    if (c.kind === 'person') {
      setPersonForm(null);
      setStack((s) => s.filter((id) => id !== c.id));
    } else setEventForm(null);
  };

  const openPerson = (id: string) => setStack((s) => [...s, id]);
  const editEvent = (id: string) => {
    const e = events.find((x) => x.id === id);
    if (e) setEventForm({ id, initial: eventFormOf(e) });
  };
  const eventLabel = (id: string) => {
    const e = events.find((x) => x.id === id);
    return e ? `${ymd(parseDate(e.event_date))} ${e.summary}` : '';
  };
  /** 在人物頁或派系頁按＋：新聞就放在那一頁 */
  const owner = current ? `p:${current.id}` : openFaction ? `f:${openFaction}` : '';
  const newEvent = () => setEventForm({ id: null, initial: emptyEventForm(today, owner) });

  /** 人物卡：整張卡是派系淡底色，右上角派系標籤（無派系＝虛線） */
  const personCard = (p: DppPerson, { onClick }: { dragging: boolean; onClick: () => void }) => {
    const f = factionLook(p.faction);
    const chip = p.faction
      ? { background: f.ink, color: DPP_COLORS.paper, border: `1px solid ${f.ink}` }
      : { background: DPP_COLORS.paleBg, color: DPP_COLORS.none.ink, border: `1px dashed ${DPP_COLORS.none.color}` };
    return (
      <button type="button" className="fac-pcard" style={{ background: f.tint }} onClick={onClick}>
        <span className={`fac-pcard-chip${p.faction_auto ? ' is-auto' : ''}`} style={chip}>
          {p.faction_auto && (
            <span className="fac-auto-mark" title="派系是自動寫入的，尚未確認">
              自動
            </span>
          )}
          {f.name}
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

  // 搜尋或篩選標籤時只看得到部分人，不能拖曳排序；只選派系時該派系的人都在，可以拖
  const canReorder = !query.trim() && !tag;
  const reorder = (ids: string[]) => void run(() => setDppPersonOrder(ids), '已更新排序');
  /** 拖到另一層：group key 是「派系:層級」 */
  const moveTier = (id: string, toGroup: string, ids: string[]) => {
    const t = Number(toGroup.split(':').pop()) as Tier;
    const p = peopleById.get(id);
    // 拖到第三、四層：剛好等於依職位自動分到的那層就存 null
    const tier = (t === 3 || t === 4) && p && autoTier(p) === t ? null : t;
    void run(() => moveDppPersonTier(id, tier, ids), `${p?.name ?? ''} 已移到${TIER_NAMES[t]}`);
  };
  const resetOrder = (ids: string[]) => void run(() => setDppPersonOrder(ids, true), '已重設為預設排序');
  const resetBtn = (list: DppPerson[]) =>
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
  const tierHead = (t: Tier, list: DppPerson[]) => (
    <div className="fac-tier-head">
      <h3 className="fac-subtier-title">
        {TIER_NAMES[t]}（{list.length}）
      </h3>
      {list.length > 0 && resetBtn(list)}
    </div>
  );

  return (
    <div className="fac-layer">
      <div className="review-scroll">
        <div className="fac-content">
          <label className="fac-search">
            <SearchIcon />
            <input
              type="search"
              aria-label="搜尋"
              placeholder="搜尋姓名、別名、職位、標籤"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          {allFactions.length > 0 && (
            <div className="chips fac-tag-filter" role="group" aria-label="依派系篩選">
              {allFactions.map(({ faction, count }) => {
                const look = factionLook(faction);
                const on = factionFilter === faction;
                return (
                  <button
                    key={faction ?? 'none'}
                    type="button"
                    className="chip fac-faction-chip"
                    aria-pressed={on}
                    style={on ? { background: look.ink, borderColor: look.ink, color: DPP_COLORS.paper } : { borderColor: look.color }}
                    onClick={() => setFactionFilter(on ? undefined : faction)}
                  >
                    {look.name}（{count}）
                  </button>
                );
              })}
            </div>
          )}
          {tags.length > 0 && (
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
                第一次使用要先在 Supabase 執行 supabase/dpp.sql。
              </p>
              <button className="btn" style={{ height: 40 }} onClick={() => void reload()}>
                重試
              </button>
            </div>
          )}
          {loading && people.length === 0 && !error && <p className="fac-muted">載入中…</p>}

          {!loading && !error && shownPeople.length === 0 && (
            <p className="fac-muted">{people.length ? '沒有符合的人物' : '還沒有人物：按下方「新增人物」'}</p>
          )}
          {/* 先依派系分區，派系內再分層（整個派系只有一層第三或第四層時不另標層級） */}
          {factionSections.map(({ faction, count, tiers }) => {
              const look = factionLook(faction);
              const onlyOther = tiers.length === 1 && tiers[0].tier >= 3;
              return (
                <section key={faction ?? 'none'} className="fac-faction-section" aria-label={look.name} style={{ borderTopColor: look.color }}>
                  <h2 className="fac-faction-title" style={{ color: look.ink }}>
                    <button type="button" className="fac-faction-open" onClick={() => setOpenFaction(faction)}>
                      <span className="fac-faction-dot" style={{ background: look.color }} aria-hidden="true" />
                      {look.name}
                      {look.lai && <span className="fac-lai">{look.lai}</span>}
                      <span className="fac-muted">（{count}）</span>
                      <span className="fac-faction-more">派系頁 ›</span>
                    </button>
                  </h2>
                  <DppCardGrid
                    groups={TIERS.map((t) => {
                      const list = tiers.find((x) => x.tier === t)?.list ?? [];
                      const head =
                        onlyOther && t === tiers[0].tier ? list.length > 0 && canReorder && <div className="fac-tier-head">{resetBtn(list)}</div> : tierHead(t, list);
                      return { key: `${faction ?? ''}:${t}`, people: list, head };
                    })}
                    reorderable={canReorder}
                    renderCard={personCard}
                    onOpen={openPerson}
                    onReorder={reorder}
                    onMove={moveTier}
                  />
                </section>
              );
            })}
          {canReorder && shownPeople.length > 1 && (
            <p className="fac-muted" style={{ margin: 0, fontSize: 12 }}>
              長按卡片可以拖曳排序，也可以拖到同一派系的另一層；預設依職位位階，同職位的人排在一起。
            </p>
          )}
        </div>
      </div>
      <div className="review-bar">
        <h1 style={{ flex: 1 }}>民進黨派系</h1>
        <button
          className="btn btn-outline-primary fac-bar-btn"
          onClick={() => {
            const f = emptyPersonForm('');
            // 正在看某個派系時，新增的人預設就是這個派系
            if (factionFilter) f.faction = factionFilter;
            setPersonForm({ id: null, initial: f });
          }}
        >
          新增人物
        </button>
        <button className="icon-btn" aria-label="切換頁面" aria-expanded={navOpen} onClick={() => setNavOpen((v) => !v)}>
          <Dots />
        </button>
      </div>
      {navOpen && <NavMenu current="dpp" onGo={onGo} onClose={() => setNavOpen(false)} />}

      {openFaction !== undefined && (
        <DppFactionView
          key={openFaction ?? 'none'}
          faction={openFaction}
          people={people}
          peopleById={peopleById}
          events={events}
          renderCard={personCard}
          onBack={() => setOpenFaction(undefined)}
          onOpenPerson={openPerson}
          onEditEvent={editEvent}
        />
      )}
      {current && (
        <DppPersonView
          key={current.id}
          person={current}
          peopleById={peopleById}
          events={events}
          onBack={() => setStack((s) => s.slice(0, -1))}
          onEditPerson={() => setPersonForm({ id: current.id, initial: personFormOf(current) })}
          onEditEvent={editEvent}
          onOpenFaction={(f) => {
            setOpenFaction(f);
            setStack([]);
          }}
        />
      )}

      {/* 新聞只從派系頁或人物頁新增（一則一頁），人物表上不放＋ */}
      {owner && (
        <button className="fab" aria-label="新增新聞" onClick={newEvent}>
          <Plus />
        </button>
      )}

      {personForm && (
        <DppPersonForm
          id={personForm.id}
          initial={personForm.initial}
          people={people}
          busy={busy}
          onSave={(v) => void savePerson(v)}
          onDelete={personForm.id ? () => setConfirm({ kind: 'person', id: personForm.id!, label: personForm.initial.name }) : undefined}
          onClose={() => setPersonForm(null)}
        />
      )}
      {eventForm && (
        <DppEventForm
          id={eventForm.id}
          initial={eventForm.initial}
          people={people}
          busy={busy}
          onSave={(v) => void saveEvent(v)}
          onDelete={eventForm.id ? () => setConfirm({ kind: 'event', id: eventForm.id!, label: eventLabel(eventForm.id!) }) : undefined}
          onClose={() => setEventForm(null)}
        />
      )}
      {confirm && (
        <ConfirmDialog
          message={
            confirm.kind === 'person'
              ? `確定要刪除「${confirm.label}」嗎？他人物頁上的新聞也會一起刪除。`
              : `確定要刪除這則新聞嗎？\n${confirm.label}`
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
