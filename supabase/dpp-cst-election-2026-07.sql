-- 民進黨 2026-07-19 全代會中常委改選（ETtoday 3203990）
-- 在 Supabase SQL Editor 執行；可重複執行（已存在就跳過）。需要先跑過 factions.sql 的更新八（fac_events.factions）。

-- 1. 新人物：鄭文婷（報導稱湧言會，中執委落選）。職位報導沒寫，先留空。
insert into public.fac_people (name, role, party, faction, faction_auto, tier, tags, note) values
('鄭文婷', null, 'DPP', '湧言會', true, null, '{}', '2026-07 全代會：湧言會中執委參選人，得 14 票落選（ETtoday）。現職待查。')
on conflict (name) do nothing;

-- 2. 事件（掛在所有提到的派系：新潮流、綠色友誼連線、正國會、湧言會、民主活水、蘇系、英系、陳亭妃系統，以及奧援湧言會的陳其邁系統）
insert into public.fac_events (event_date, source_url, note, party, summary, factions)
select '2026-07-19', 'https://www.ettoday.net/news/20260719/3203990.htm',
  'ETtoday（記者杜冠霖）〈沒有王定宇！湧言會獲奧援驚險保1席中常委　新潮流大贏家〉。湧言會鄭文婷中執委僅 14 票意外落馬；湧言會只有 2 席中執委，不足以自保 1 席中常委，正國會（4 席中執委）也有 1 票要奧援民主活水。湧言會改派林智鴻參選，獲邁系奧援驚險保 1。王定宇發文：「在高雄，我們支持黃捷擔任民進黨高雄市黨部主委，也支持林智鴻擔任中常委」。中常委當選：新潮流許智傑、林俊憲、簡舒培；綠色友誼連線鍾佩玲；正國會陳茂松；湧言會林智鴻；民主活水陳培瑜；蘇系張宏陸；英系王世堅；妃系陳怡珍。',
  'DPP',
  '全代會改選中常委：新潮流拿 3 席最多，湧言會改派林智鴻、靠邁系奧援驚險保 1 席，其餘派系各 1 席',
  array['新潮流', '湧言會', '陳其邁系統', '正國會', '民主活水', '綠色友誼連線', '蘇系', '英系', '陳亭妃系統']
where not exists (select 1 from public.fac_events where source_url = 'https://www.ettoday.net/news/20260719/3203990.htm');

-- 3. 相關人物（事件會出現在這些人的人物頁；事件卡片不列人名）
insert into public.fac_relations (event_id, from_person, to_person, polarity, detail)
select e.id, p.id, null, 'unclear', null
from public.fac_events e
join public.fac_people p on p.party = 'DPP' and p.name in (
  '王定宇', '鄭文婷', '林智鴻', '黃捷',
  '許智傑', '林俊憲', '簡舒培', '鍾佩玲', '陳茂松', '陳培瑜', '張宏陸', '王世堅', '陳怡珍'
)
where e.source_url = 'https://www.ettoday.net/news/20260719/3203990.htm'
  and not exists (select 1 from public.fac_relations r where r.event_id = e.id and r.from_person = p.id);
