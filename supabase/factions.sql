-- 派系分頁的資料表。到 Supabase → SQL Editor 貼上執行一次即可（可重複執行，不會刪資料）。
-- 和時間軸的 events 完全分開，也不會被「只保留一年」的自動清除刪掉。
--
-- 權限：和時間軸一樣不需登入，任何人都能看、新增、編輯、刪除。
-- ⚠️ 取捨：任何知道網址的人都能改或刪資料（使用者的決定）。

create table if not exists public.fac_people (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  aliases text[] not null default '{}',   -- 新聞常用的別稱、簡稱、職稱
  role text,                              -- 目前職位
  party text not null default 'KMT',      -- 目前只追國民黨，保留欄位以後用
  tags text[] not null default '{}',      -- 長期標籤，例如「某某辦公室出身」「地方派系：某某」
  note text,                              -- 長期背景備註
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fac_events (
  id uuid primary key default gen_random_uuid(),
  summary text,                           -- 已不使用（摘要＝誰對誰），保留舊資料
  event_date date not null,
  source_url text not null,               -- 新聞網址（必填）
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 事件裡的「誰對誰」。to_person 為 null＝這件事只牽涉 from_person 一個人。
create table if not exists public.fac_relations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.fac_events(id) on delete cascade,
  from_person uuid not null references public.fac_people(id) on delete cascade,
  to_person uuid references public.fac_people(id) on delete cascade,
  polarity text not null default 'unclear' check (polarity in ('positive','negative','unclear')),
  detail text,                            -- 自己填的細節，例如 聲援、反對、合作
  created_at timestamptz not null default now(),
  check (to_person is null or to_person <> from_person)
);

create index if not exists fac_events_date_idx on public.fac_events (event_date desc);
create index if not exists fac_relations_event_idx on public.fac_relations (event_id);
create index if not exists fac_relations_from_idx on public.fac_relations (from_person);
create index if not exists fac_relations_to_idx on public.fac_relations (to_person);

alter table public.fac_people enable row level security;
alter table public.fac_events enable row level security;
alter table public.fac_relations enable row level security;

do $$
declare t text;
begin
  foreach t in array array['fac_people','fac_events','fac_relations'] loop
    execute format('drop policy if exists "anyone reads" on public.%I', t);
    execute format('drop policy if exists "anyone inserts" on public.%I', t);
    execute format('drop policy if exists "anyone updates" on public.%I', t);
    execute format('drop policy if exists "anyone deletes" on public.%I', t);
    execute format('create policy "anyone reads" on public.%I for select using (true)', t);
    execute format('create policy "anyone inserts" on public.%I for insert with check (true)', t);
    execute format('create policy "anyone updates" on public.%I for update using (true) with check (true)', t);
    execute format('create policy "anyone deletes" on public.%I for delete using (true)', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated, service_role', t);
  end loop;
end $$;

-- 2026-12-14 更新：人物加「經歷」；事件不再用一句話摘要（摘要＝誰對誰）。已建過表的專案再執行一次整份即可。
alter table public.fac_people add column if not exists career jsonb not null default '[]'::jsonb; -- [{period, title}]
alter table public.fac_events alter column summary drop not null;

-- 2026-12-14 更新二：長期關係（不靠單一新聞，例如盧媽三子 → 盧秀燕、夫妻、老長官）與陣營。
create table if not exists public.fac_ties (
  id uuid primary key default gen_random_uuid(),
  from_person uuid not null references public.fac_people(id) on delete cascade,
  to_person uuid not null references public.fac_people(id) on delete cascade,
  polarity text not null default 'positive' check (polarity in ('positive','negative','unclear')),
  detail text,                            -- 例如 盧媽三子、夫妻、前副市長
  created_at timestamptz not null default now(),
  check (to_person <> from_person)
);
create index if not exists fac_ties_from_idx on public.fac_ties (from_person);
create index if not exists fac_ties_to_idx on public.fac_ties (to_person);
alter table public.fac_ties enable row level security;
drop policy if exists "anyone reads" on public.fac_ties;
drop policy if exists "anyone inserts" on public.fac_ties;
drop policy if exists "anyone updates" on public.fac_ties;
drop policy if exists "anyone deletes" on public.fac_ties;
create policy "anyone reads" on public.fac_ties for select using (true);
create policy "anyone inserts" on public.fac_ties for insert with check (true);
create policy "anyone updates" on public.fac_ties for update using (true) with check (true);
create policy "anyone deletes" on public.fac_ties for delete using (true);
grant select, insert, update, delete on public.fac_ties to anon, authenticated, service_role;

-- 陣營（手動）：null＝依資料自動推估；zheng / zheng:lean / lu / lu:lean / swing（游離）/ none（未表態）
alter table public.fac_people add column if not exists camp text;

-- 2026-12-14 更新三：人物重要性。1＝第一層、2＝第二層、null＝一般（第 3 層）
alter table public.fac_people add column if not exists tier smallint check (tier in (1, 2));

-- 2026-12-15 更新四：人物卡手動排序（同一層內，小的在前；null＝依職位位階的預設排序）
alter table public.fac_people add column if not exists sort_order integer;

-- 2026-12-15 更新五：民進黨派系分頁。人物用既有的 party 欄位（KMT／DPP）分開，再加：
--   fac_people.faction：民進黨派系（如 新潮流、英系、正國會…；null＝無派系／不明）
--   fac_events.party：事件屬於哪一黨的分頁（舊資料都是國民黨）
alter table public.fac_people add column if not exists faction text;
alter table public.fac_events add column if not exists party text not null default 'KMT';
create index if not exists fac_people_party_idx on public.fac_people (party);
create index if not exists fac_events_party_idx on public.fac_events (party);

-- 2026-12-15 更新六：重要性分四層。1、2 手動；3、4 可手動指定，null＝依職位自動（黨團幹部以前＝第三層、立委以後＝第四層）
alter table public.fac_people drop constraint if exists fac_people_tier_check;
alter table public.fac_people add constraint fac_people_tier_check check (tier between 1 and 4);

-- 2026-12-15 更新七：派系是否為 Claude 自動寫入（true＝自動寫入、尚未確認；使用者在表單改過或按「確認」後為 false）
alter table public.fac_people add column if not exists faction_auto boolean not null default false;

-- 2026-12-15 更新八：民進黨事件可以掛到派系（派系頁的新聞）。空陣列＝沒有掛派系
alter table public.fac_events add column if not exists factions text[] not null default '{}';
