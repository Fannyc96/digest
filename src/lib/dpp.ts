// 民進黨派系分頁的純邏輯（不碰 React、不碰資料庫）。
// 和國民黨的 factions.ts 完全分開（使用者決定兩邊不連動）：需要的小工具在這裡各自一份。

// ---------- 型別（資料表 dpp_people、dpp_events，見 supabase/dpp.sql） ----------
export interface CareerItem {
  period: string;
  title: string;
}

export interface DppPerson {
  id: string;
  name: string;
  aliases: string[];
  role: string | null;
  tags: string[];
  note: string | null;
  career: CareerItem[];
  /** 派系內的重要性 1–4；null＝依職位自動（第三或第四層） */
  tier: number | null;
  /** 同一層內的手動排序（小的在前）；null＝依職位位階 */
  sort_order: number | null;
  /** 派系；null＝無派系／不明 */
  faction: string | null;
  /** true＝派系是 Claude 依網路資料寫入、使用者還沒確認 */
  faction_auto: boolean;
}
export type DppPersonInput = Pick<DppPerson, 'name' | 'aliases' | 'role' | 'tags' | 'note' | 'career' | 'tier' | 'faction' | 'faction_auto'>;

/** 一則新聞只放在一個頁面：faction（派系頁）或 person_id（人物頁），都沒有＝只在事件列表 */
export interface DppEvent {
  id: string;
  event_date: string; // YYYY-MM-DD
  source_url: string;
  summary: string;
  note: string | null;
  faction: string | null;
  person_id: string | null;
}
export type DppEventInput = Omit<DppEvent, 'id'>;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

// ---------- 文字小工具 ----------
/** 「a、b, c」或換行分隔的文字 → 去空白、去重的陣列 */
export function splitList(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,，、;；\n]/)) {
    const s = raw.trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}
export const joinList = (xs: string[]) => xs.join('、');

/** 經歷文字（一行一筆「期間｜職位」；沒有｜時開頭是年份就拆開）→ 陣列 */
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

// ---------- 職位位階與分層 ----------
/** 職位位階（數字小的在前）。看職位文字的關鍵字，中常委也看標籤 */
export const ROLE_RANKS: [string, RegExp][] = [
  ['總統', /^總統(?!府)/],
  ['副總統', /^副總統/],
  ['黨主席', /^(民進黨)?(黨)?主席/],
  ['行政院長', /行政院(副院)?長/],
  ['六都市長', /(台北|臺北|新北|桃園|台中|臺中|台南|臺南|高雄)市長/],
  ['副主席', /副主席/],
  ['秘書長', /^(民進黨|黨|總統府|行政院)?(副)?秘書長|兼(副)?秘書長/],
  ['立法院長', /立法院(副院)?長|^(副)?院長/],
  ['縣市長', /(市|縣)長/],
  ['部會首長', /部長|署長|政務委員|(?<!(?:文傳|組發|考紀|政策|青年|婦女)會)(主委|主任委員)/],
  ['黨團幹部', /總召|書記長|黨團/],
  ['立委', /立委|立法委員/],
  ['黨務主管', /(文傳|組發|考紀|政策|青年|婦女)會(主委|主任委員)|黨部主(委|任委員)/],
  ['議長', /議長/],
  ['中常委', /中常委/],
  ['議員', /議員/],
];
export function roleRank(p: Pick<DppPerson, 'role' | 'tags'>): number {
  const role = (p.role ?? '').trim();
  if (role.startsWith('前')) return ROLE_RANKS.length + (p.tags.includes('中常委') ? -2 : 0);
  const real = role.replace(/[（(][^）)]*候選[^）)]*[）)]/g, '').replace(/[^・、\s（）()]*候選人/g, '');
  const text = `${real} ${p.tags.includes('中常委') ? '中常委' : ''}`;
  const i = ROLE_RANKS.findIndex(([, re]) => re.test(text));
  return i < 0 ? ROLE_RANKS.length + 1 : i;
}

export type Tier = 1 | 2 | 3 | 4;
export const TIERS: Tier[] = [1, 2, 3, 4];
export const TIER_NAMES: Record<Tier, string> = { 1: '第一層', 2: '第二層', 3: '第三層', 4: '第四層' };
/** 沒有手動指定層級：位階在「黨團幹部」以前（含）＝第三層，其餘＝第四層 */
export const autoTier = (p: Pick<DppPerson, 'role' | 'tags'>): 3 | 4 =>
  roleRank(p) <= ROLE_RANKS.findIndex(([n]) => n === '黨團幹部') ? 3 : 4;
export const tierOf = (p: Pick<DppPerson, 'tier' | 'role' | 'tags'>): Tier =>
  p.tier === 1 || p.tier === 2 || p.tier === 3 || p.tier === 4 ? p.tier : autoTier(p);
export const TIER_OPTIONS: [string, string][] = [
  ['1', '第一層'],
  ['2', '第二層'],
  ['3', '第三層'],
  ['4', '第四層'],
  ['', '自動（依職位）'],
];

/** 人物卡的順序：層級 → 手動排序 → 職位位階 → 姓名 */
export function sortPeople(people: DppPerson[]): DppPerson[] {
  return [...people].sort((a, b) => {
    if (tierOf(a) !== tierOf(b)) return tierOf(a) - tierOf(b);
    const sa = a.sort_order ?? Infinity;
    const sb = b.sort_order ?? Infinity;
    if (sa !== sb) return sa - sb;
    return roleRank(a) - roleRank(b) || a.name.localeCompare(b.name, 'zh-Hant');
  });
}

// ---------- 拖曳排序 ----------
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}
export interface DropSlot {
  group: number;
  index: number;
  x: number;
  y: number;
}
export interface DropSpot {
  group: number;
  gap: number;
  index: number;
  side: 'before' | 'after' | 'into';
}
/** 拖曳落點：最近的卡，左半＝插前面、右半＝後面；空的一層＝放進去。放回原位回傳 null */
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
export const gapToIndex = (from: number, gap: number) => (gap > from ? gap - 1 : gap);

// ---------- 派系 ----------
/** 和賴清德的親疏（使用者的判斷，帶問號＝推測）；沒寫＝不標 */
export type LaiStance = '親賴？' | '非賴？';
/**
 * 預設派系：順序＝人物頁的區塊順序（使用者指定）。
 * 顏色一律只用 nipponcolors.com 上有的色（使用者決定）：color＝主色、ink＝同色系較深的色（文字、實心標籤底）。
 * 人物卡底色是主色疊 12% 在胡粉上（網站沒有夠淡的色，所以用透明度，不另外調色）。
 */
export const DPP_FACTIONS: { name: string; color: string; ink: string; lai?: LaiStance }[] = [
  { name: '新潮流', color: '#00896C', ink: '#096148' }, // 青竹／ビロード
  { name: '湧言會', color: '#8B81C3', ink: '#70649A', lai: '親賴？' }, // 藤／二藍
  { name: '英系', color: '#33A6B8', ink: '#336774', lai: '非賴？' }, // 浅葱／錆御納戸
  { name: '正國會', color: '#ED784A', ink: '#9A5034', lai: '親賴？' }, // 纁／弁柄
  { name: '蘇系', color: '#005CAF', ink: '#0B346E', lai: '非賴？' }, // 瑠璃／瑠璃紺
  { name: '綠色友誼連線', color: '#90B44B', ink: '#5B622E', lai: '親賴？' }, // 鶸萌黄／海松
  { name: '民主活水', color: '#E16B8C', ink: '#8E354A', lai: '親賴？' }, // 紅梅／蘇芳
  { name: '陳其邁系統', color: '#B47157', ink: '#724938' }, // 唐茶／百塩茶
  { name: '陳亭妃系統', color: '#C1328E', ink: '#6D2E5B', lai: '非賴？' }, // 牡丹／蒲葡
];
export const NO_FACTION = '無派系／不明';
/** 其他顏色（也都取自 nipponcolors.com） */
export const DPP_COLORS = {
  other: { color: '#77969A', ink: '#566C73' }, // 深川鼠／藍鼠：表單自訂的新派系
  none: { color: '#BDC0BA', ink: '#656765' }, // 白鼠／鈍：無派系
  paper: '#FFFFFB', // 胡粉：卡片底、實心標籤上的字
  paleBg: '#FCFAF2', // 白練：無派系標籤底
};
const TINT_ALPHA = 0.12;

/** 顏色混合：t＝0 原色、1＝target */
export function mixHex(hex: string, target: string, t: number): string {
  const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = c(hex);
  const b = c(target);
  return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** 主色疊一層透明在胡粉上（CSS background 值） */
function tintOf(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const layer = `rgba(${r}, ${g}, ${b}, ${TINT_ALPHA})`;
  return `linear-gradient(${layer}, ${layer}), ${DPP_COLORS.paper}`;
}

export interface FactionLook {
  name: string;
  color: string;
  /** 文字與實心標籤底（比 color 深） */
  ink: string;
  /** 人物卡底色（CSS background 值） */
  tint: string;
  lai?: LaiStance;
}
/** 預設派系用自己的顏色，其他自訂派系用深川鼠，無派系用灰 */
export function factionLook(name: string | null): FactionLook {
  const known = name ? DPP_FACTIONS.find((f) => f.name === name) : undefined;
  const c = known ?? (name ? DPP_COLORS.other : DPP_COLORS.none);
  return {
    name: name || NO_FACTION,
    color: c.color,
    ink: c.ink,
    tint: name ? tintOf(c.color) : DPP_COLORS.paper,
    lai: known?.lai,
  };
}

/** 派系選項：預設派系＋資料裡出現過的其他派系（人數多的在前） */
export function factionOptions(people: DppPerson[]): string[] {
  const base = DPP_FACTIONS.map((f) => f.name);
  const n = new Map<string, number>();
  for (const p of people) if (p.faction && !base.includes(p.faction)) n.set(p.faction, (n.get(p.faction) ?? 0) + 1);
  const extra = [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')).map(([f]) => f);
  return [...base, ...extra];
}

export interface FactionSection {
  faction: string | null;
  count: number;
  /** 派系內再分層（只列有人的層） */
  tiers: { tier: Tier; list: DppPerson[] }[];
}
/** 人物頁：先依派系分區（預設順序 → 其他 → 無派系），區內再分層；沒有人的派系不列 */
export function groupByFaction(people: DppPerson[]): FactionSection[] {
  const keys: (string | null)[] = [...factionOptions(people), null];
  return keys
    .map((faction) => {
      const mine = sortPeople(people.filter((p) => (p.faction || null) === faction));
      const tiers = TIERS.map((tier) => ({ tier, list: mine.filter((p) => tierOf(p) === tier) })).filter((t) => t.list.length > 0);
      return { faction, count: mine.length, tiers };
    })
    .filter((s) => s.count > 0);
}

// ---------- 人物 ----------
export function searchPeople(people: DppPerson[], query: string): DppPerson[] {
  const q = query.trim().toLowerCase();
  if (!q) return people;
  return people.filter((p) => [p.name, p.role ?? '', ...p.aliases, ...p.tags].some((s) => s.toLowerCase().includes(q)));
}

/** 所有用過的標籤，用得多的在前 */
export function allTags(people: DppPerson[]): string[] {
  const n = new Map<string, number>();
  for (const p of people) for (const t of p.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')).map(([t]) => t);
}

export interface PersonForm {
  name: string;
  aliases: string;
  role: string;
  tags: string;
  note: string;
  career: string;
  /** '1'–'4'；''＝自動 */
  tier: string;
  /** ''＝無派系 */
  faction: string;
  factionAuto: boolean;
}
export const emptyPersonForm = (name = ''): PersonForm => ({
  name,
  aliases: '',
  role: '',
  tags: '',
  note: '',
  career: '',
  tier: '',
  faction: '',
  factionAuto: false,
});
export const personFormOf = (p: DppPerson): PersonForm => ({
  name: p.name,
  aliases: joinList(p.aliases),
  role: p.role ?? '',
  tags: joinList(p.tags),
  note: p.note ?? '',
  career: careerText(p.career ?? []),
  tier: p.tier ? String(p.tier) : '',
  faction: p.faction ?? '',
  factionAuto: !!p.faction_auto,
});

/** 驗證人物表單；同名（含別名撞名）視為錯誤。selfId＝編輯中的人物 */
export function normalizePerson(f: PersonForm, people: DppPerson[], selfId: string | null = null): Result<DppPersonInput> {
  const name = f.name.trim();
  if (!name) return { ok: false, error: '請填寫姓名' };
  const clash = people.find((p) => p.id !== selfId && (p.name === name || p.aliases.includes(name)));
  if (clash) return { ok: false, error: `「${name}」已經是 ${clash.name} 的名字或別名` };
  const faction = f.faction.trim() || null;
  return {
    ok: true,
    value: {
      name,
      aliases: splitList(f.aliases).filter((a) => a !== name),
      role: f.role.trim() || null,
      tags: splitList(f.tags),
      note: f.note.trim() || null,
      career: parseCareer(f.career),
      tier: ['1', '2', '3', '4'].includes(f.tier) ? Number(f.tier) : null,
      faction,
      faction_auto: !!faction && f.factionAuto,
    },
  };
}

// ---------- 新聞 ----------
/** 放在哪一頁（表單的下拉選單值）：'f:派系'、'p:人物 id'、''＝不放 */
export type OwnerKey = string;
export const ownerKeyOf = (e: Pick<DppEvent, 'faction' | 'person_id'>): OwnerKey =>
  e.faction ? `f:${e.faction}` : e.person_id ? `p:${e.person_id}` : '';

export interface EventForm {
  date: string;
  url: string;
  summary: string;
  note: string;
  owner: OwnerKey;
}
export const emptyEventForm = (today: string, owner: OwnerKey = ''): EventForm => ({ date: today, url: '', summary: '', note: '', owner });
export const eventFormOf = (e: DppEvent): EventForm => ({
  date: e.event_date,
  url: e.source_url,
  summary: e.summary,
  note: e.note ?? '',
  owner: ownerKeyOf(e),
});

const isUrl = (s: string) => /^https?:\/\/\S+\.\S+/.test(s);

/** 驗證新聞表單：日期、網址、一句話摘要必填 */
export function normalizeEvent(f: EventForm): Result<DppEventInput> {
  const url = f.url.trim();
  if (!f.date) return { ok: false, error: '請選擇日期' };
  if (!url) return { ok: false, error: '請填寫新聞網址' };
  if (!isUrl(url)) return { ok: false, error: '新聞網址要以 http:// 或 https:// 開頭' };
  const summary = f.summary.trim();
  if (!summary) return { ok: false, error: '請填寫一句話摘要' };
  return {
    ok: true,
    value: {
      event_date: f.date,
      source_url: url,
      summary,
      note: f.note.trim() || null,
      faction: f.owner.startsWith('f:') ? f.owner.slice(2) : null,
      person_id: f.owner.startsWith('p:') ? f.owner.slice(2) : null,
    },
  };
}

export const byDateDesc = (a: DppEvent, b: DppEvent) => b.event_date.localeCompare(a.event_date) || a.id.localeCompare(b.id);
/** 派系頁的新聞，新到舊 */
export const factionEvents = (events: DppEvent[], faction: string) => events.filter((e) => e.faction === faction).sort(byDateDesc);
/** 人物頁的新聞，新到舊 */
export const personEvents = (events: DppEvent[], personId: string) => events.filter((e) => e.person_id === personId).sort(byDateDesc);
