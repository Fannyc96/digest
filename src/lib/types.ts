// 對應 seed.sql 的 public.events
export type CategoryId =
  | 'international'
  | 'allied'
  | 'adversary'
  | 'cross_strait'
  | 'defense'
  | 'trade_tech';

export type Precision = 'day' | 'range' | 'approx';
export type Status = 'pending' | 'approved' | 'dismissed';
export type Origin = 'manual' | 'auto' | 'import';
/** week = 雙週：從週一開始的 14 天（這週＋隔週）；month = 月：從週一開始連續 4 週、一欄一週；year = 從 anchor 所在月份起連續 12 個月 */
export type Scale = 'week' | 'month' | 'year';

export interface EventRow {
  id: string;
  category: CategoryId;
  stakeholder: string | null;
  title: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  date_precision: Precision;
  date_label: string;
  confirmed: boolean;
  important: boolean;
  location: string | null;
  note: string | null;
  status: Status;
  origin: Origin;
  source_title: string | null;
  source_url: string | null;
  ai_reason: string | null;
  /** 手動排序（在 +N 清單長按拖曳設定）；數字小的優先，null＝用預設排序 */
  manual_rank?: number | null;
  /** 例行事件（如每週中常會）：排序一律排在其他事件之後 */
  routine?: boolean | null;
  /** 自動搜尋提出的「更新建議」：指向要更新的既有事件 id；null＝新事件 */
  update_of?: string | null;
  created_at?: string;
  updated_at?: string;
}

// ---------- 派系分頁（supabase/factions.sql） ----------
export type Polarity = 'positive' | 'negative' | 'unclear';

/** 經歷一筆：期間（如 2008–2016、2024–）＋職位 */
export interface CareerItem {
  period: string;
  title: string;
}

export interface Person {
  id: string;
  name: string;
  aliases: string[];
  role: string | null;
  tags: string[];
  note: string | null;
  career: CareerItem[];
  /** 手動陣營：null＝依資料自動推估（見 factions.ts 的 CAMPS、estimateCamp） */
  camp: string | null;
  /** 重要性：1 最重要、2 次之、null＝一般（第 3 層） */
  tier: number | null;
  /** 人物卡的手動排序（同一層內，小的在前）；null＝依預設（職位位階） */
  sort_order: number | null;
}
export type PersonInput = Pick<
  Person,
  'name' | 'aliases' | 'role' | 'tags' | 'note' | 'career' | 'camp' | 'tier'
>;

/** 長期關係：不靠單一新聞（例如盧媽三子 → 盧秀燕、夫妻、老長官）；關係圖不論期間都納入 */
export interface Tie {
  id: string;
  from_person: string;
  to_person: string;
  polarity: Polarity;
  detail: string | null;
}
export type TieInput = Pick<Tie, 'to_person' | 'polarity' | 'detail'>;

/** 國民黨派系事件：摘要就是它的關係（誰 → 對象）。民進黨的新聞在 dpp.ts（資料表 dpp_events），和這裡無關 */
export interface FacEvent {
  id: string;
  event_date: string; // YYYY-MM-DD
  source_url: string;
  note: string | null;
}
export type FacEventInput = Pick<FacEvent, 'event_date' | 'source_url' | 'note'>;

export interface Relation {
  id: string;
  event_id: string;
  from_person: string;
  /** null＝這件事只牽涉 from_person 一個人 */
  to_person: string | null;
  polarity: Polarity;
  detail: string | null;
}
export type RelationInput = Pick<Relation, 'from_person' | 'to_person' | 'polarity' | 'detail'>;

/** 新增／更新時送給資料庫的欄位 */
export type EventInput = Pick<
  EventRow,
  | 'category'
  | 'stakeholder'
  | 'title'
  | 'start_date'
  | 'end_date'
  | 'date_precision'
  | 'date_label'
  | 'confirmed'
  | 'important'
  | 'location'
  | 'note'
>;
