-- 民進黨派系分頁的資料表（和國民黨的 fac_* 完全分開，互不影響）。
-- 到 Supabase → SQL Editor 貼上執行；可重複執行，不會刪資料、不會重複搬。
-- 和時間軸的 events 也分開，不受「只保留一年」清除影響。權限全開（使用者的決定）。

-- 人物
create table if not exists public.dpp_people (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  aliases text[] not null default '{}',
  role text,                                  -- 目前職位，例如「立委・高雄市黨部主委」
  tags text[] not null default '{}',
  note text,                                  -- 背景文字
  career jsonb not null default '[]'::jsonb,  -- [{period, title}]
  tier smallint check (tier between 1 and 4), -- 派系內的重要性；null＝依職位自動（第三或第四層）
  sort_order integer,                         -- 同一層內的手動排序；null＝依職位位階
  faction text,                               -- 派系；null＝無派系／不明
  faction_auto boolean not null default false,-- true＝派系是 Claude 寫入、使用者還沒確認
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 新聞：一則只放在一個頁面（一個派系，或一個人，或都不放＝只在事件列表）
create table if not exists public.dpp_events (
  id uuid primary key default gen_random_uuid(),
  event_date date not null,
  source_url text not null,
  summary text not null,                      -- 一句話摘要
  note text,
  faction text,                               -- 放在這個派系的頁面
  person_id uuid references public.dpp_people(id) on delete cascade, -- 放在這個人的頁面（人刪掉，他頁面上的新聞一起刪）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (faction is null or person_id is null)
);
create index if not exists dpp_events_date_idx on public.dpp_events (event_date desc);
create index if not exists dpp_events_person_idx on public.dpp_events (person_id);

alter table public.dpp_people enable row level security;
alter table public.dpp_events enable row level security;
do $$
declare t text;
begin
  foreach t in array array['dpp_people','dpp_events'] loop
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

-- ---------- 一次性搬家：把 fac_* 裡 party = 'DPP' 的資料複製過來（舊資料先不刪，見 dpp-cleanup-old.sql） ----------
-- 長期關係不搬（民進黨不用長期關係，使用者決定）。

insert into public.dpp_people (id, name, aliases, role, tags, note, career, tier, sort_order, faction, faction_auto, created_at, updated_at)
select id, name, aliases, role, tags, note, career, tier, sort_order, faction, faction_auto, created_at, updated_at
from public.fac_people
where party = 'DPP'
on conflict (id) do nothing;

-- 新聞：原本同時掛多個派系／多個人的，每個頁面各一則（已經拆過的就是一則一頁）。dpp_events 已有資料就不再搬。
do $$
declare
  e record;
  f text;
  pid uuid;
  s text;
begin
  if exists (select 1 from public.dpp_events) then
    return;
  end if;
  for e in select * from public.fac_events where party = 'DPP' loop
    s := coalesce(
      nullif(trim(e.summary), ''),
      (select detail from public.fac_relations where event_id = e.id and detail is not null limit 1),
      '（未填摘要）'
    );
    foreach f in array coalesce(e.factions, '{}') loop
      insert into public.dpp_events (event_date, source_url, summary, note, faction, created_at)
      values (e.event_date, e.source_url, s, e.note, f, e.created_at);
    end loop;
    for pid in select distinct from_person from public.fac_relations where event_id = e.id loop
      insert into public.dpp_events (event_date, source_url, summary, note, person_id, created_at)
      values (e.event_date, e.source_url, s, e.note, pid, e.created_at);
    end loop;
    if coalesce(array_length(e.factions, 1), 0) = 0
       and not exists (select 1 from public.fac_relations where event_id = e.id) then
      insert into public.dpp_events (event_date, source_url, summary, note, created_at)
      values (e.event_date, e.source_url, s, e.note, e.created_at);
    end if;
  end loop;

  -- ETtoday 中常委改選：只有新潮流頁用改短的摘要，其他頁用完整的一句話
  update public.dpp_events
  set summary = '全代會改選中常委：新潮流拿 3 席最多，湧言會改派林智鴻、靠邁系奧援驚險保 1 席，其餘派系各 1 席'
  where source_url = 'https://www.ettoday.net/news/20260719/3203990.htm'
    and faction is distinct from '新潮流'
    and summary = '2026全代會改選中常委：新潮流拿 3 席最多，';
end $$;
