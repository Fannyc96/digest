// 派系分頁的純邏輯（不碰 React、不碰資料庫）
import type { CareerItem, FacEvent, FacEventInput, Person, PersonInput, Polarity, Relation, RelationInput, Tie, TieInput } from './types';

export const POLARITY_TEXT: Record<Polarity, string> = { positive: '正向', negative: '負向', unclear: '未明' };

/** 「a、b, c」或換行分隔的文字 → 去空白、去重的陣列（標籤、別名共用） */
export function splitList(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,，、;；\n]/)) {
    const s = raw.trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export const joinList = (xs: string[]) => xs.join('、');

// ---------- 經歷 ----------
/**
 * 經歷文字（一行一筆）→ 陣列。每行「期間｜職位」；沒有｜時，開頭是年份（如 2008–2016、2024–、?–?）就拆開，否則整行當職位。
 */
export function parseCareer(text: string): CareerItem[] {
  const out: CareerItem[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bar = line.search(/[｜|]/);
    if (bar >= 0) {
      const title = line.slice(bar + 1).trim();
      if (title) out.push({ period: line.slice(0, bar).trim(), title });
      continue;
    }
    const m = line.match(/^([\d?？]{1,4}\s*(?:[–\-－~～至]\s*[\d?？]{0,4})?)\s+(.+)$/);
    out.push(m ? { period: m[1].replace(/\s+/g, ''), title: m[2].trim() } : { period: '', title: line });
  }
  return out;
}

export const careerText = (xs: CareerItem[]) => xs.map((c) => (c.period ? `${c.period}｜${c.title}` : c.title)).join('\n');

// ---------- 人物 ----------
export type Tier = 1 | 2 | 3 | 4;
export const TIERS: Tier[] = [1, 2, 3, 4];
export const TIER_NAMES: Record<Tier, string> = { 1: '第一層', 2: '第二層', 3: '第三層', 4: '第四層' };
/** 沒有手動指定層級的人：位階在「黨團幹部」以前（含）＝第三層，立委以後（含前任、其他）＝第四層 */
export const autoTier = (p: Pick<Person, 'role' | 'tags'>): 3 | 4 =>
  roleRank(p) <= ROLE_RANKS.findIndex(([n]) => n === '黨團幹部') ? 3 : 4;
/** 重要性分層：fac_people.tier 手動指定（1–4），null＝依職位自動分到第三或第四層 */
export const tierOf = (p: Pick<Person, 'tier' | 'role' | 'tags'>): Tier =>
  p.tier === 1 || p.tier === 2 || p.tier === 3 || p.tier === 4 ? p.tier : autoTier(p);
/** 表單的選項：''＝自動 */
export const TIER_OPTIONS: [string, string][] = [
  ['1', '第一層'],
  ['2', '第二層'],
  ['3', '第三層'],
  ['4', '第四層'],
  ['', '自動（依職位）'],
];

export interface PersonForm {
  name: string;
  aliases: string;
  role: string;
  tags: string;
  note: string;
  career: string;
  /** '' ＝自動推估；其餘見 CampValue */
  camp: string;
  /** '1'、'2'、'3'（一般） */
  tier: string;
  ties: TieDraft[];
}

/** 長期關係的一筆（表單用）：對象可多選 */
export interface TieDraft {
  to: string[];
  polarity: Polarity;
  detail: string;
}

export const emptyTie = (): TieDraft => ({ to: [], polarity: 'positive', detail: '' });

export const emptyPersonForm = (name = ''): PersonForm => ({
  name,
  aliases: '',
  role: '',
  tags: '',
  note: '',
  career: '',
  camp: '',
  tier: '',
  ties: [],
});

export const personFormOf = (p: Person, ties: Tie[] = []): PersonForm => ({
  name: p.name,
  aliases: joinList(p.aliases),
  role: p.role ?? '',
  tags: joinList(p.tags),
  note: p.note ?? '',
  career: careerText(p.career ?? []),
  camp: p.camp ?? '',
  tier: p.tier ? String(p.tier) : '',
  ties: tiesOf(p.id, ties),
});

/** 這個人的長期關係（不論他在哪一邊），同傾向同細節的對象合成一筆 */
export function tiesOf(personId: string, ties: Tie[]): TieDraft[] {
  const out: TieDraft[] = [];
  for (const t of ties) {
    if (t.from_person !== personId && t.to_person !== personId) continue;
    const other = t.from_person === personId ? t.to_person : t.from_person;
    const detail = t.detail ?? '';
    const g = out.find((d) => d.polarity === t.polarity && d.detail === detail);
    if (g) {
      if (!g.to.includes(other)) g.to.push(other);
    } else out.push({ to: [other], polarity: t.polarity, detail });
  }
  return out;
}

/** 表單的長期關係 → 資料表的列（以 selfId 為 from）；空白列忽略、不能對自己 */
export function normalizeTies(drafts: TieDraft[], selfId: string | null): Result<TieInput[]> {
  const out: TieInput[] = [];
  const seen = new Set<string>();
  for (const d of drafts) {
    for (const to of d.to) {
      if (to === selfId) return { ok: false, error: '長期關係不能選自己' };
      const detail = d.detail.trim() || null;
      const key = `${to}|${d.polarity}|${detail}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ to_person: to, polarity: d.polarity, detail });
    }
  }
  return { ok: true, value: out };
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** 驗證人物表單；同名（含別名撞名）視為錯誤。selfId＝編輯中的人物，不跟自己比 */
export function normalizePerson(f: PersonForm, people: Person[], selfId: string | null = null): Result<PersonInput> {
  const name = f.name.trim();
  if (!name) return { ok: false, error: '請填寫姓名' };
  const clash = people.find((p) => p.id !== selfId && (p.name === name || p.aliases.includes(name)));
  if (clash) return { ok: false, error: `「${name}」已經是 ${clash.name} 的名字或別名` };
  return {
    ok: true,
    value: {
      name,
      aliases: splitList(f.aliases).filter((a) => a !== name),
      role: f.role.trim() || null,
      tags: splitList(f.tags),
      note: f.note.trim() || null,
      career: parseCareer(f.career),
      camp: f.camp || null,
      tier: ['1', '2', '3', '4'].includes(f.tier) ? Number(f.tier) : null,
    },
  };
}

/** 依姓名、別名、職位、標籤搜尋人物（不分大小寫） */
export function searchPeople(people: Person[], query: string): Person[] {
  const q = query.trim().toLowerCase();
  if (!q) return people;
  return people.filter((p) =>
    [p.name, p.role ?? '', ...p.aliases, ...p.tags].some((s) => s.toLowerCase().includes(q)),
  );
}

/** 所有用過的標籤，用得多的在前（同次數依字排序） */
export function allTags(people: Person[]): string[] {
  const n = new Map<string, number>();
  for (const p of people) for (const t of p.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')).map(([t]) => t);
}

// ---------- 事件 ----------
/** 摘要的一筆：箭頭兩邊都可以多人；對象為空＝只牽涉「誰」 */
export interface RelationDraft {
  from: string[]; // person ids
  to: string[]; // person ids；空＝沒有對象
  polarity: Polarity;
  detail: string;
}

/** 事件沒有另外的「一句話」：摘要就是一或多筆「誰 → 對象（傾向）細節」 */
export interface EventForm {
  date: string;
  url: string;
  note: string;
  relations: RelationDraft[];
}

export const emptyRelation = (): RelationDraft => ({ from: [], to: [], polarity: 'unclear', detail: '' });

export const emptyEventForm = (today: string): EventForm => ({
  date: today,
  url: '',
  note: '',
  relations: [emptyRelation()],
});

/** 資料表一列一對人；畫面上把「同傾向、同細節、對象相同的人」合回一筆（甲、乙 → 丙、丁） */
export interface RelationGroup {
  from: string[];
  to: string[];
  polarity: Polarity;
  detail: string | null;
  ids: string[];
}

export function groupRelations(rels: Relation[]): RelationGroup[] {
  // 先依「傾向＋細節＋有無對象」分桶，桶內每個「誰」收集他的對象，對象集合相同的「誰」合併
  const buckets = new Map<string, Map<string, { to: string[]; ids: string[] }>>();
  for (const r of rels) {
    const key = `${r.to_person ? r.polarity : 'solo'}|${r.detail ?? ''}`;
    const b = buckets.get(key) ?? new Map<string, { to: string[]; ids: string[] }>();
    const cur = b.get(r.from_person) ?? { to: [], ids: [] };
    if (r.to_person && !cur.to.includes(r.to_person)) cur.to.push(r.to_person);
    cur.ids.push(r.id);
    b.set(r.from_person, cur);
    buckets.set(key, b);
  }
  const out: RelationGroup[] = [];
  for (const [key, b] of buckets) {
    const [pol, ...rest] = key.split('|');
    const detail = rest.join('|') || null;
    const byTo = new Map<string, RelationGroup>();
    for (const [from, v] of b) {
      const toKey = [...v.to].sort().join(',');
      const g = byTo.get(toKey);
      if (g) {
        g.from.push(from);
        g.ids.push(...v.ids);
      } else {
        byTo.set(toKey, { from: [from], to: v.to, polarity: pol === 'solo' ? 'unclear' : (pol as Polarity), detail, ids: [...v.ids] });
      }
    }
    out.push(...byTo.values());
  }
  return out;
}

export function eventFormOf(e: FacEvent, rels: Relation[]): EventForm {
  const groups = groupRelations(rels.filter((r) => r.event_id === e.id));
  return {
    date: e.event_date,
    url: e.source_url,
    note: e.note ?? '',
    relations: groups.length
      ? groups.map((g) => ({ from: [...g.from], to: [...g.to], polarity: g.polarity, detail: g.detail ?? '' }))
      : [emptyRelation()],
  };
}

const isUrl = (s: string) => /^https?:\/\/\S+\.\S+/.test(s);

/** 驗證事件表單並展開成資料表的列（每個「誰」×每個「對象」一列）。日期、網址必填；摘要至少一筆（空白列忽略） */
export function normalizeEvent(f: EventForm): Result<{ event: FacEventInput; relations: RelationInput[] }> {
  const url = f.url.trim();
  if (!f.date) return { ok: false, error: '請選擇日期' };
  if (!url) return { ok: false, error: '請填寫新聞網址' };
  if (!isUrl(url)) return { ok: false, error: '新聞網址要以 http:// 或 https:// 開頭' };

  const relations: RelationInput[] = [];
  const seen = new Set<string>();
  for (const r of f.relations) {
    if (r.from.length === 0 && r.to.length === 0) continue; // 整列空白
    if (r.from.length === 0) return { ok: false, error: '摘要的每一筆都要選「誰」' };
    if (r.from.some((p) => r.to.includes(p))) return { ok: false, error: '同一個人不能同時在箭頭兩邊' };
    const detail = r.detail.trim() || null;
    for (const from of r.from) {
      for (const to of r.to.length ? r.to : [null]) {
        const polarity = to ? r.polarity : 'unclear';
        const key = `${from}|${to}|${polarity}|${detail}`;
        if (seen.has(key)) continue;
        seen.add(key);
        relations.push({ from_person: from, to_person: to, polarity, detail });
      }
    }
  }
  if (relations.length === 0) return { ok: false, error: '摘要至少要有一筆（選一位相關人物）' };
  return { ok: true, value: { event: { event_date: f.date, source_url: url, note: f.note.trim() || null }, relations } };
}

/** 事件的一行文字（刪除確認用）：「甲、乙 → 丙 聲援；丁」 */
export function eventText(rels: Relation[], nameOf: (id: string) => string): string {
  return groupRelations(rels)
    .map((g) =>
      [g.from.map(nameOf).join('、'), g.to.length ? ` → ${g.to.map(nameOf).join('、')}` : '', g.detail ? ` ${g.detail}` : ''].join(''),
    )
    .join('；');
}

// ---------- 統計 ----------
export const involves = (r: Relation, personId: string) => r.from_person === personId || r.to_person === personId;

/** 這個人相關的事件，新到舊 */
export function eventsOf(personId: string, events: FacEvent[], rels: Relation[]): FacEvent[] {
  const ids = new Set(rels.filter((r) => involves(r, personId)).map((r) => r.event_id));
  return events.filter((e) => ids.has(e.id)).sort(byDateDesc);
}

export const byDateDesc = (a: FacEvent, b: FacEvent) => b.event_date.localeCompare(a.event_date) || a.id.localeCompare(b.id);

export interface Activity {
  last: string; // 最近一次事件的日期
  count: number; // 相關事件數
}

/** 每個人的最近事件日期與事件數（沒有事件的人不在 Map 裡） */
export function activityOf(events: FacEvent[], rels: Relation[]): Map<string, Activity> {
  const dateOf = new Map(events.map((e) => [e.id, e.event_date]));
  const evs = new Map<string, Set<string>>();
  const out = new Map<string, Activity>();
  for (const r of rels) {
    const d = dateOf.get(r.event_id);
    if (!d) continue;
    for (const p of [r.from_person, r.to_person]) {
      if (!p) continue;
      const set = evs.get(p) ?? new Set<string>();
      set.add(r.event_id);
      evs.set(p, set);
      const cur = out.get(p);
      out.set(p, { last: cur && cur.last > d ? cur.last : d, count: set.size });
    }
  }
  return out;
}

/** 人物列表排序：最近有事件的在前，沒有事件的依姓名 */
/**
 * 職位位階（數字小的在前）。看職位文字的關鍵字，中常委也看標籤；同位階的人會排在一起。
 * 「前…」「…當選人」以外的現任職位才算；一個人符合多個時取最高的。
 */
export const ROLE_RANKS: [string, RegExp][] = [
  ['總統', /^總統(?!府)/],
  ['副總統', /^副總統/],
  ['黨主席', /^(國民黨|民進黨)?(黨)?主席/],
  ['行政院長', /行政院(副院)?長/],
  // 六都市長 > 副主席 > 秘書長 > 立法院長 > 政黨 > 其他縣市長（使用者指定）
  ['六都市長', /(台北|臺北|新北|桃園|台中|臺中|台南|臺南|高雄)市長/],
  ['副主席', /副主席/],
  // 只算黨、總統府、行政院的秘書長（民間團體的秘書長不算）
  ['秘書長', /^(國民黨|民進黨|黨|總統府|行政院)?(副)?秘書長|兼(副)?秘書長/],
  ['立法院長', /立法院(副院)?長|^(副)?院長/],
  ['政黨', /^政黨/], // 把整個政黨當一個「人」時（如民眾黨），職位填「政黨」
  ['縣市長', /(市|縣)長/], // 「當選人」也算；「候選人」在 roleRank 先去掉
  // 政府部會；黨內委員會（文傳會、組發會…）的主委不算，見「黨務主管」
  ['部會首長', /部長|署長|政務委員|(?<!(?:(?:文傳|組發|考紀|政策|青年|婦女)會|黨部))(主委|主任委員)/],
  ['黨團幹部', /總召|書記長|黨團/],
  ['立委', /立委|立法委員/],
  ['黨務主管', /(文傳|組發|考紀|政策|青年|婦女)會(主委|主任委員)|黨部主(委|任委員)/],
  ['議長', /議長/],
  ['中常委', /中常委/],
  ['議員', /議員/],
];
export function roleRank(p: Pick<Person, 'role' | 'tags'>): number {
  const role = (p.role ?? '').trim();
  if (role.startsWith('前')) return ROLE_RANKS.length + (p.tags.includes('中常委') ? -2 : 0); // 前任：排在議員之後（中常委仍和中常委一起）
  // 「候選人」不算數：去掉含「候選」的括號，以及「某某市長候選人」這種字
  const real = role.replace(/[（(][^）)]*候選[^）)]*[）)]/g, '').replace(/[^・、\s（）()]*候選人/g, '');
  const text = `${real} ${p.tags.includes('中常委') ? '中常委' : ''}`;
  const i = ROLE_RANKS.findIndex(([, re]) => re.test(text));
  return i < 0 ? ROLE_RANKS.length + 1 : i;
}

/**
 * 人物卡的順序：重要性分層 → 手動排序（sort_order，有設的在前）→ 職位位階 → 姓名。
 * act 保留給呼叫端（目前不用最近事件排序）。
 */
export function sortPeople(people: Person[], _act?: Map<string, Activity>): Person[] {
  return [...people].sort((a, b) => {
    if (tierOf(a) !== tierOf(b)) return tierOf(a) - tierOf(b);
    const sa = a.sort_order ?? Infinity;
    const sb = b.sort_order ?? Infinity;
    if (sa !== sb) return sa - sb;
    return roleRank(a) - roleRank(b) || a.name.localeCompare(b.name, 'zh-Hant');
  });
}

/** 把 list 的第 from 個移到第 to 個 */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** 拖曳時量到的一個落點：一張卡（index ≥ 0）或空的一層（index＝-1，放進去就是第一個） */
export interface DropSlot {
  group: number;
  index: number;
  x: number;
  y: number;
}
export interface DropSpot {
  group: number;
  /** 插在這一組的第幾個位置（0＝最前面、n＝最後面；以拖曳前的順序計） */
  gap: number;
  /** 畫插入線的卡（group＋index；空的一層 index＝-1） */
  index: number;
  side: 'before' | 'after' | 'into';
}

/**
 * 拖曳卡片時的落點：可以跨組（跨層）。找離指標最近的卡，指標在它左半＝插在它前面、右半＝後面；
 * 最近的是空的一層＝放進那一層。放回原位（不會變）時回傳 null。
 */
export function dropSpot(slots: DropSlot[], from: { group: number; index: number }, x: number, y: number): DropSpot | null {
  let hit: DropSlot | null = null;
  let best = Infinity;
  for (const s of slots) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < best) {
      best = d;
      hit = s;
    }
  }
  if (!hit) return null;
  if (hit.index < 0) return { group: hit.group, gap: 0, index: -1, side: 'into' };
  const side = x < hit.x ? 'before' : 'after';
  const gap = side === 'before' ? hit.index : hit.index + 1;
  if (hit.group === from.group && (gap === from.index || gap === from.index + 1)) return null;
  return { group: hit.group, gap, index: hit.index, side };
}

/** 一組只有一排時的簡寫（測試與單層用） */
export function dropGap(centers: { x: number; y: number }[], from: number, x: number, y: number) {
  const s = dropSpot(centers.map((c, index) => ({ group: 0, index, ...c })), { group: 0, index: from }, x, y);
  return s && { gap: s.gap, card: s.index, side: s.side };
}

/** 同一組內：插入位置 gap（以拖曳前的順序計）→ moveItem 的 to */
export const gapToIndex = (from: number, gap: number) => (gap > from ? gap - 1 : gap);

// ---------- 陣營 ----------
/** 目前的兩大陣營（短期現狀）。要改陣營就改這裡；領袖用姓名對應人物 */
/** color＝填色、雲；ink＝文字與標籤底（color 太淺時另給深一點的，對白字／白底需 ≥ 4.5:1） */
export const CAMPS = [
  { id: 'zheng', leader: '鄭麗文', name: '鄭麗文陣營', short: '鄭', color: '#986DB2', ink: '#8D65A6', light: '#CCB6D8', tint: '#EFE8F3', paleTint: '#F8F5FA' },
  { id: 'lu', leader: '盧秀燕', name: '盧秀燕陣營', short: '盧', color: '#51A8DD', ink: '#377296', light: '#A8D4EE', tint: '#E3F1FA', paleTint: '#F3F9FD' },
] as const;
export type CampId = (typeof CAMPS)[number]['id'];

export type Stance = { kind: 'core' | 'lean'; camp: CampId } | { kind: 'swing' } | { kind: 'none' };

/** 資料表 camp 欄位的值 ↔ Stance。null／空字串＝自動推估 */
export function parseCamp(v: string | null): Stance | null {
  if (!v) return null;
  if (v === 'swing') return { kind: 'swing' };
  if (v === 'none') return { kind: 'none' };
  const [id, lean] = v.split(':');
  const camp = CAMPS.find((c) => c.id === id);
  return camp ? { kind: lean === 'lean' ? 'lean' : 'core', camp: camp.id } : null;
}

export const CAMP_OPTIONS: [string, string][] = [
  ['', '自動推估'],
  ...CAMPS.flatMap((c): [string, string][] => [
    [c.id, c.name],
    [`${c.id}:lean`, `偏${c.leader}`],
  ]),
  ['swing', '游離'],
  ['none', '未表態'],
];

/** 短版：鄭陣營／偏鄭／游離／未表態（人物卡標籤） */
export function stanceShort(s: Stance): string {
  if (s.kind === 'swing') return '游離';
  if (s.kind === 'none') return '未表態';
  const c = CAMPS.find((x) => x.id === s.camp)!;
  return s.kind === 'core' ? `${c.short}陣營` : `偏${c.short}`;
}

export function stanceText(s: Stance): string {
  if (s.kind === 'swing') return '游離';
  if (s.kind === 'none') return '未表態';
  const c = CAMPS.find((x) => x.id === s.camp)!;
  return s.kind === 'core' ? c.name : `偏${c.leader}`;
}

export interface CampScore {
  pos: number;
  neg: number;
}

/** 長期關係的權重（一筆長期關係抵幾次新聞互動） */
export const TIE_WEIGHT = 3;

/**
 * 依資料推估陣營。陣營成員＝領袖＋手動設為該陣營核心的人。
 * 和每個陣營成員的正向／負向互動（新聞同一事件同一對只算一次；長期關係算 TIE_WEIGHT 次）加總後：
 * - 領袖本人＝核心；完全沒有互動＝未表態；同時對兩個以上陣營有正向互動＝游離
 * - 否則看淨分（正 − 負）最高的陣營領先第二名多少：≥ 3 核心、> 0 偏向、其餘游離
 */
export function estimateCamp(
  personId: string,
  people: Person[],
  events: FacEvent[],
  rels: Relation[],
  ties: Tie[],
  since?: string,
): { stance: Stance; scores: Record<CampId, CampScore> } {
  const members = campMembers(people);
  const scores = Object.fromEntries(CAMPS.map((c) => [c.id, { pos: 0, neg: 0 }])) as Record<CampId, CampScore>;
  for (const c of CAMPS) if (members.leaders.get(c.id) === personId) return { stance: { kind: 'core', camp: c.id }, scores };

  const campOf = (id: string): CampId | undefined => members.of.get(id);
  const bump = (other: string, pol: Polarity, w: number) => {
    const c = campOf(other);
    if (!c || pol === 'unclear') return;
    scores[c][pol === 'positive' ? 'pos' : 'neg'] += w;
  };
  const dateOf = new Map(events.map((e) => [e.id, e.event_date]));
  const seen = new Set<string>();
  for (const r of rels) {
    if (!r.to_person || !involves(r, personId)) continue;
    const d = dateOf.get(r.event_id);
    if (!d || (since && d < since)) continue;
    const other = r.from_person === personId ? r.to_person : r.from_person;
    const key = `${r.event_id}|${other}|${r.polarity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bump(other, r.polarity, 1);
  }
  for (const t of ties) {
    if (t.from_person !== personId && t.to_person !== personId) continue;
    bump(t.from_person === personId ? t.to_person : t.from_person, t.polarity, TIE_WEIGHT);
  }

  const list = CAMPS.map((c) => ({ id: c.id, ...scores[c.id], net: scores[c.id].pos - scores[c.id].neg }));
  if (list.every((x) => x.pos === 0 && x.neg === 0)) return { stance: { kind: 'none' }, scores };
  if (list.filter((x) => x.pos > 0).length > 1) return { stance: { kind: 'swing' }, scores };
  const sorted = [...list].sort((a, b) => b.net - a.net);
  const lead = sorted[0].net - sorted[1].net;
  if (lead >= 3) return { stance: { kind: 'core', camp: sorted[0].id }, scores };
  if (lead > 0) return { stance: { kind: 'lean', camp: sorted[0].id }, scores };
  return { stance: { kind: 'swing' }, scores };
}

/** 陣營核心成員：領袖＋手動設為核心的人（推估只看他們，避免互相推估繞圈） */
function campMembers(people: Person[]) {
  const leaders = new Map<CampId, string>();
  const of = new Map<string, CampId>();
  for (const c of CAMPS) {
    const p = people.find((x) => x.name === c.leader);
    if (p) {
      leaders.set(c.id, p.id);
      of.set(p.id, c.id);
    }
  }
  for (const p of people) {
    const s = parseCamp(p.camp);
    if (s?.kind === 'core' && !of.has(p.id)) of.set(p.id, s.camp);
  }
  return { leaders, of };
}

/** 每個人的陣營：手動設定優先，否則推估 */
export function stancesOf(
  people: Person[],
  events: FacEvent[],
  rels: Relation[],
  ties: Tie[],
  since?: string,
): Map<string, { stance: Stance; manual: boolean; scores: Record<CampId, CampScore> }> {
  const out = new Map<string, { stance: Stance; manual: boolean; scores: Record<CampId, CampScore> }>();
  for (const p of people) {
    const est = estimateCamp(p.id, people, events, rels, ties, since);
    const manual = parseCamp(p.camp);
    out.set(p.id, { stance: manual ?? est.stance, manual: !!manual, scores: est.scores });
  }
  return out;
}

/** 陣營在圖上的位置（0–1）：第一個陣營在左、第二個在右，游離在中間，未表態在下方 */
export function anchorOf(s: Stance): { x: number; y?: number; strength: number } {
  if (s.kind === 'none') return { x: 0.5, y: 0.95, strength: 0.6 };
  if (s.kind === 'swing') return { x: 0.5, strength: 0.5 };
  const left = CAMPS[0].id === s.camp;
  if (s.kind === 'core') return { x: left ? 0.15 : 0.85, strength: 1 };
  return { x: left ? 0.33 : 0.67, strength: 0.8 };
}

// ---------- 關係圖 ----------
export interface GraphNode {
  id: string;
  count: number; // 期間內的事件數
}
export interface GraphEdge {
  a: string; // a < b（無方向）
  b: string;
  pos: number;
  neg: number;
  unclear: number;
  /** 長期關係的筆數（不受期間影響） */
  tiePos: number;
  tieNeg: number;
  tieUnclear: number;
}

const emptyEdge = (a: string, b: string): GraphEdge => ({ a, b, pos: 0, neg: 0, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 });

/**
 * 期間內（since 之後，含當天；undefined＝全部）的人物與兩兩關係。同一事件同一對同一傾向只算一次。
 * 長期關係（ties）不論期間都納入；只有長期關係的人 count 為 0。
 */
export function graphOf(
  events: FacEvent[],
  rels: Relation[],
  since?: string,
  ties: Tie[] = [],
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const dateOf = new Map(events.map((e) => [e.id, e.event_date]));
  const nodeEvents = new Map<string, Set<string>>();
  const edges = new Map<string, GraphEdge>();
  const seen = new Set<string>();
  for (const r of rels) {
    const d = dateOf.get(r.event_id);
    if (!d || (since && d < since)) continue;
    for (const p of [r.from_person, r.to_person]) {
      if (!p) continue;
      const s = nodeEvents.get(p) ?? new Set<string>();
      s.add(r.event_id);
      nodeEvents.set(p, s);
    }
    if (!r.to_person) continue;
    const [a, b] = r.from_person < r.to_person ? [r.from_person, r.to_person] : [r.to_person, r.from_person];
    const key = `${r.event_id}|${a}|${b}|${r.polarity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const e = edges.get(`${a}|${b}`) ?? emptyEdge(a, b);
    if (r.polarity === 'positive') e.pos++;
    else if (r.polarity === 'negative') e.neg++;
    else e.unclear++;
    edges.set(`${a}|${b}`, e);
  }
  for (const t of ties) {
    for (const p of [t.from_person, t.to_person]) if (!nodeEvents.has(p)) nodeEvents.set(p, new Set());
    const [a, b] = t.from_person < t.to_person ? [t.from_person, t.to_person] : [t.to_person, t.from_person];
    const e = edges.get(`${a}|${b}`) ?? emptyEdge(a, b);
    if (t.polarity === 'positive') e.tiePos++;
    else if (t.polarity === 'negative') e.tieNeg++;
    else e.tieUnclear++;
    edges.set(`${a}|${b}`, e);
  }
  const nodes = [...nodeEvents.entries()].map(([id, s]) => ({ id, count: s.size })).sort((x, y) => y.count - x.count || x.id.localeCompare(y.id));
  return { nodes, edges: [...edges.values()] };
}

/** 一條邊的整體傾向：正負相抵後的結果；相等（含都沒有）為未明 */
export function edgeTone(e: GraphEdge): Polarity {
  const pos = e.pos + e.tiePos * TIE_WEIGHT;
  const neg = e.neg + e.tieNeg * TIE_WEIGHT;
  if (pos > neg) return 'positive';
  if (neg > pos) return 'negative';
  return 'unclear';
}

export interface Point {
  x: number;
  y: number;
}

/**
 * 力導向排版（固定結果，不用亂數）：所有人互斥；正向、未明關係拉近，負向關係額外互斥；再往中心收。
 * 最後把整張圖縮放到 [pad, size - pad] 內，回傳每個人的座標。
 */
/** 同標籤的拉力（相當於幾次正向互動，再除以 √(人數−1)） */
export const TAG_PULL = 1;

/** 長期標籤相同的人分成一組（至少 2 人；只看 ids 裡的人） */
export function tagGroups(people: Person[], ids: Iterable<string>): string[][] {
  const want = new Set(ids);
  const m = new Map<string, string[]>();
  for (const p of people) {
    if (!want.has(p.id)) continue;
    for (const t of p.tags) m.set(t, [...(m.get(t) ?? []), p.id]);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

export function forceLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  size = 1000,
  iterations = 300,
  anchors?: Map<string, { x: number; y?: number; strength: number }>,
  groups: string[][] = [],
): Map<string, Point> {
  const n = nodes.length;
  const pos = new Map<string, Point>();
  if (n === 0) return pos;
  const c = size / 2;
  if (n === 1) return new Map([[nodes[0].id, { x: c, y: c }]]);
  // 初始：依序排在黃金角螺旋上（固定、分散）
  nodes.forEach((node, i) => {
    const r = (size * 0.4 * Math.sqrt(i + 0.5)) / Math.sqrt(n);
    const t = i * 2.399963;
    pos.set(node.id, { x: c + r * Math.cos(t), y: c + r * Math.sin(t) });
  });

  const k = size / Math.sqrt(n) / 1.6; // 理想間距
  const gravity = 1.2; // 讓整群維持在約 size/2 的半徑內（與人數無關）
  for (let it = 0; it < iterations; it++) {
    const temp = (size / 10) * (1 - it / iterations) + 0.5;
    const disp = new Map<string, Point>(nodes.map((x) => [x.id, { x: 0, y: 0 }]));
    const push = (a: string, b: string, f: (d: number) => number) => {
      // f(距離) > 0：a、b 互相推開；< 0：互相拉近
      const p = pos.get(a)!;
      const q = pos.get(b)!;
      let dx = p.x - q.x;
      let dy = p.y - q.y;
      let d = Math.hypot(dx, dy);
      if (d < 0.01) {
        dx = 0.01;
        dy = 0.01;
        d = Math.hypot(dx, dy);
      }
      const fx = (dx / d) * f(d);
      const fy = (dy / d) * f(d);
      const da = disp.get(a)!;
      const db = disp.get(b)!;
      da.x += fx;
      da.y += fy;
      db.x -= fx;
      db.y -= fy;
    };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) push(nodes[i].id, nodes[j].id, (d) => (k * k) / d);
    for (const e of edges) {
      if (!pos.has(e.a) || !pos.has(e.b)) continue;
      const pull = Math.min(3, e.pos + e.tiePos * TIE_WEIGHT + (e.unclear + e.tieUnclear) * 0.3);
      const neg = e.neg + e.tieNeg * TIE_WEIGHT;
      if (pull > 0) push(e.a, e.b, (d) => (-(d * d) / k) * pull);
      if (neg > 0) push(e.a, e.b, (d) => ((k * k) / d) * Math.min(3, neg) * 1.5);
    }
    // 同一個長期標籤的人互相拉近；標籤越多人拉力越弱，避免大標籤把所有人擠成一團
    for (const g of groups) {
      const ids = g.filter((id) => pos.has(id));
      const pull = TAG_PULL / Math.sqrt(Math.max(1, ids.length - 1));
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) push(ids[i], ids[j], (d) => (-(d * d) / k) * pull);
    }
    for (const node of nodes) {
      const p = pos.get(node.id)!;
      const d = disp.get(node.id)!;
      // 有陣營位置的人往該位置拉（x 一定拉，y 有指定才拉），沒有的往中心收
      const an = anchors?.get(node.id);
      d.x += ((an ? an.x * size : c) - p.x) * gravity * (an ? 1 + 2 * an.strength : 1);
      d.y += ((an?.y !== undefined ? an.y * size : c) - p.y) * gravity * (an?.y !== undefined ? 1 + 2 * an.strength : 1);
      const len = Math.max(Math.hypot(d.x, d.y), 0.01);
      p.x += (d.x / len) * Math.min(len, temp);
      p.y += (d.y / len) * Math.min(len, temp);
    }
  }

  // 縮放到固定範圍（保持長寬比），避免畫面上點太小或擠成一團
  const pts = [...pos.values()];
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const pad = size * 0.08;
  const scale = (size - 2 * pad) / Math.max(maxX - minX, maxY - minY, 1);
  const ox = (size - (maxX - minX) * scale) / 2;
  const oy = (size - (maxY - minY) * scale) / 2;
  for (const p of pts) {
    p.x = ox + (p.x - minX) * scale;
    p.y = oy + (p.y - minY) * scale;
  }
  return pos;
}
