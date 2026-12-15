import { CONFIG_ERROR, supabase } from './supabase';
import type {
  EventInput,
  EventRow,
  FacEvent,
  FacEventInput,
  Person,
  PersonInput,
  Relation,
  Tie,
  TieInput,
  RelationInput,
  Status,
} from './types';
import type { DppEvent, DppEventInput, DppPerson, DppPersonInput } from './dpp';

function client() {
  if (!supabase) throw new Error(CONFIG_ERROR);
  return supabase;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** 讀取所有已核准與待審核的事件（RLS 也只允許這兩種） */
export async function fetchEvents(): Promise<EventRow[]> {
  const { data, error } = await client()
    .from('events')
    .select('*')
    .in('status', ['approved', 'pending'])
    .order('start_date');
  check(error);
  return (data ?? []) as EventRow[];
}

/** 刪掉結束日早於 cutoff 的事件（所有狀態），只保留過去一年＋未來 */
export async function purgeOlderThan(cutoff: string): Promise<void> {
  const { error } = await client().from('events').delete().lt('end_date', cutoff);
  check(error);
}

export async function createEvent(input: EventInput): Promise<void> {
  const { error } = await client()
    .from('events')
    .insert({ ...input, status: 'approved', origin: 'manual' });
  check(error);
}

export async function updateEvent(
  id: string,
  input: Partial<EventInput> & { status?: Status; update_of?: string | null },
): Promise<void> {
  const { error } = await client().from('events').update(input).eq('id', id);
  check(error);
}

export async function setStatus(id: string, status: Status): Promise<void> {
  await updateEvent(id, { status });
}

/**
 * 設定手動排序：ids 依新順序寫入 manual_rank = 0, 1, 2…；reset 時全部清成 null（回到預設排序）。
 */
export async function setManualOrder(ids: string[], reset = false): Promise<void> {
  const results = await Promise.all(
    ids.map((id, i) => client().from('events').update({ manual_rank: reset ? null : i }).eq('id', id)),
  );
  for (const r of results) check(r.error);
}

/**
 * 核准「更新建議」：把建議的內容（或審核時編輯過的 value）寫回原事件，再刪掉這筆建議。
 * 原事件已不存在時，改成把建議本身當新事件核准。
 */
export async function applyUpdate(proposal: EventRow, originalExists: boolean, value?: EventInput): Promise<void> {
  const fields: EventInput = value ?? {
    category: proposal.category,
    stakeholder: proposal.stakeholder,
    title: proposal.title,
    start_date: proposal.start_date,
    end_date: proposal.end_date,
    date_precision: proposal.date_precision,
    date_label: proposal.date_label,
    confirmed: proposal.confirmed,
    important: proposal.important,
    location: proposal.location,
    note: proposal.note,
  };
  if (!originalExists || !proposal.update_of) {
    await updateEvent(proposal.id, { ...fields, status: 'approved', update_of: null });
    return;
  }
  await updateEvent(proposal.update_of, fields);
  await deleteEvent(proposal.id);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await client().from('events').delete().eq('id', id);
  check(error);
}

// ---------- 國民黨派系分頁（supabase/factions.sql）：不受一年保留期限影響 ----------
// fac_* 裡可能還留著搬到 dpp_* 之前的民進黨舊資料（party = 'DPP'），一律只讀 party = 'KMT'。

export async function fetchFactions(): Promise<{ people: Person[]; events: FacEvent[]; relations: Relation[]; ties: Tie[] }> {
  const c = client();
  const [p, e, r, t] = await Promise.all([
    c.from('fac_people').select('id,name,aliases,role,tags,note,career,camp,tier,sort_order').eq('party', 'KMT').order('name'),
    c.from('fac_events').select('id,event_date,source_url,note').eq('party', 'KMT').order('event_date', { ascending: false }),
    c.from('fac_relations').select('id,event_id,from_person,to_person,polarity,detail'),
    c.from('fac_ties').select('id,from_person,to_person,polarity,detail'),
  ]);
  check(p.error);
  check(e.error);
  check(r.error);
  check(t.error);
  const people = (p.data ?? []) as Person[];
  const events = (e.data ?? []) as FacEvent[];
  const ids = new Set(people.map((x) => x.id));
  const evIds = new Set(events.map((x) => x.id));
  return {
    people,
    events,
    relations: ((r.data ?? []) as Relation[]).filter((x) => evIds.has(x.event_id)),
    ties: ((t.data ?? []) as Tie[]).filter((x) => ids.has(x.from_person) && ids.has(x.to_person)),
  };
}

/** 人物卡手動排序：依 ids 的順序寫入 sort_order；reset＝清掉（回到預設排序） */
export async function setPersonOrder(ids: string[], reset = false): Promise<void> {
  const results = await Promise.all(
    ids.map((id, i) => client().from('fac_people').update({ sort_order: reset ? null : i }).eq('id', id)),
  );
  for (const r of results) check(r.error);
}

/** 新增人物，回傳新的 id（事件表單裡可以直接新增人物） */
export async function createPerson(input: PersonInput): Promise<string> {
  const { data, error } = await client().from('fac_people').insert(input).select('id').single();
  check(error);
  return (data as { id: string }).id;
}

/** 把人移到另一層（tier：1、2，或 null＝一般），並把那一層排成 ids 的順序 */
export async function movePersonTier(id: string, tier: number | null, ids: string[]): Promise<void> {
  const { error } = await client().from('fac_people').update({ tier, updated_at: new Date().toISOString() }).eq('id', id);
  check(error);
  await setPersonOrder(ids);
}

export async function updatePerson(id: string, input: PersonInput): Promise<void> {
  const { error } = await client()
    .from('fac_people')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id);
  check(error);
}

/** 刪除人物；資料庫會一併刪掉牽涉他的關係（事件本身保留） */
export async function deletePerson(id: string): Promise<void> {
  const { error } = await client().from('fac_people').delete().eq('id', id);
  check(error);
}

/** 新增或更新事件；關係一律整批換掉（先刪舊的再寫新的） */
export async function saveFacEvent(id: string | null, event: FacEventInput, relations: RelationInput[]): Promise<void> {
  const c = client();
  let eventId = id;
  if (eventId) {
    const { error } = await c
      .from('fac_events')
      .update({ ...event, updated_at: new Date().toISOString() })
      .eq('id', eventId);
    check(error);
    const del = await c.from('fac_relations').delete().eq('event_id', eventId);
    check(del.error);
  } else {
    const { data, error } = await c.from('fac_events').insert(event).select('id').single();
    check(error);
    eventId = (data as { id: string }).id;
  }
  const { error } = await c.from('fac_relations').insert(relations.map((r) => ({ ...r, event_id: eventId })));
  check(error);
}

export async function deleteFacEvent(id: string): Promise<void> {
  const { error } = await client().from('fac_events').delete().eq('id', id);
  check(error);
}

/** 換掉這個人的所有長期關係（不論他在哪一邊），新的一律以他為 from */
export async function saveTies(personId: string, ties: TieInput[]): Promise<void> {
  const c = client();
  const a = await c.from('fac_ties').delete().eq('from_person', personId);
  check(a.error);
  const b = await c.from('fac_ties').delete().eq('to_person', personId);
  check(b.error);
  if (ties.length === 0) return;
  const { error } = await c.from('fac_ties').insert(ties.map((t) => ({ ...t, from_person: personId })));
  check(error);
}

// ---------- 民進黨派系分頁（supabase/dpp.sql）：資料表 dpp_*，和國民黨的 fac_* 完全分開 ----------

export async function fetchDpp(): Promise<{ people: DppPerson[]; events: DppEvent[] }> {
  const c = client();
  const [p, e] = await Promise.all([
    c.from('dpp_people').select('id,name,aliases,role,tags,note,career,tier,sort_order,faction,faction_auto').order('name'),
    c.from('dpp_events').select('id,event_date,source_url,summary,note,faction,person_id').order('event_date', { ascending: false }),
  ]);
  check(p.error);
  check(e.error);
  return { people: (p.data ?? []) as DppPerson[], events: (e.data ?? []) as DppEvent[] };
}

export async function createDppPerson(input: DppPersonInput): Promise<string> {
  const { data, error } = await client().from('dpp_people').insert(input).select('id').single();
  check(error);
  return (data as { id: string }).id;
}

export async function updateDppPerson(id: string, input: DppPersonInput): Promise<void> {
  const { error } = await client()
    .from('dpp_people')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id);
  check(error);
}

/** 刪除人物；他人物頁上的新聞會一起刪掉 */
export async function deleteDppPerson(id: string): Promise<void> {
  const { error } = await client().from('dpp_people').delete().eq('id', id);
  check(error);
}

/** 人物卡手動排序：依 ids 的順序寫入 sort_order；reset＝清掉 */
export async function setDppPersonOrder(ids: string[], reset = false): Promise<void> {
  const results = await Promise.all(ids.map((id, i) => client().from('dpp_people').update({ sort_order: reset ? null : i }).eq('id', id)));
  for (const r of results) check(r.error);
}

/** 把人移到另一層，並把那一層排成 ids 的順序 */
export async function moveDppPersonTier(id: string, tier: number | null, ids: string[]): Promise<void> {
  const { error } = await client().from('dpp_people').update({ tier, updated_at: new Date().toISOString() }).eq('id', id);
  check(error);
  await setDppPersonOrder(ids);
}

export async function saveDppEvent(id: string | null, input: DppEventInput): Promise<void> {
  const c = client();
  const { error } = id
    ? await c
        .from('dpp_events')
        .update({ ...input, updated_at: new Date().toISOString() })
        .eq('id', id)
    : await c.from('dpp_events').insert(input);
  check(error);
}

export async function deleteDppEvent(id: string): Promise<void> {
  const { error } = await client().from('dpp_events').delete().eq('id', id);
  check(error);
}
