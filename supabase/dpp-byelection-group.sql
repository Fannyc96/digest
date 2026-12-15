-- 2026-12-15：立委補選協調小組（風傳媒 2026-12-09〈慎防國會防線再退　民進黨立委補選協調小組成立　總召集人、跨派系名單曝光〉）。可重複執行。

-- 1. 劉維鈞：新增（報導只寫「新潮流系統」，未寫職位；派系是 Claude 依報導寫入）。直接放第三層
insert into public.fac_people (name, role, party, faction, faction_auto, tier, tags, note) values
('劉維鈞', null, 'DPP', '新潮流', true, 3, '{}', '2026-12 立委補選協調小組成員，報導稱「新潮流系統」。現職待查。')
on conflict (name) do nothing;

-- 2. 第四層（含依職位自動算出的第四層）改放第三層：目前這 7 人都已是第二、三層，只有劉維鈞需要指定（見上）
update public.fac_people set tier = 3, updated_at = now()
  where party = 'DPP' and name in ('張宏陸', '莊瑞雄', '陳培瑜', '陳茂松', '林智鴻', '林益邦', '劉維鈞') and (tier is null or tier = 4);

-- 3. 事件
insert into public.fac_events (event_date, source_url, note, party, summary)
select '2026-12-09', 'https://www.storm.mg/article/11189366',
  '風傳媒（記者鍾秉哲）。12/25 有 7 席民進黨立委（另 1 席國民黨）轉任縣市長，民進黨中執會通過補選提名辦法並成立協調小組，逐區協商人選後推薦給賴清德。總召集人：徐國勇、邱義仁。成員：蘇系張宏陸、英系莊瑞雄、民主活水陳培瑜、正國會陳茂松、湧言會林智鴻、綠色友誼林益邦、新潮流劉維鈞。',
  'DPP',
  '民進黨成立立委補選協調小組，徐國勇、邱義仁任總召，成員橫跨各派系'
where not exists (select 1 from public.fac_events where source_url = 'https://www.storm.mg/article/11189366');

insert into public.fac_relations (event_id, from_person, to_person, polarity, detail)
select e.id, p.id, null, 'unclear', null
from public.fac_events e
join public.fac_people p on p.party = 'DPP' and p.name in ('張宏陸', '莊瑞雄', '陳培瑜', '陳茂松', '林智鴻', '林益邦', '劉維鈞')
where e.source_url = 'https://www.storm.mg/article/11189366'
  and not exists (select 1 from public.fac_relations r where r.event_id = e.id and r.from_person = p.id);

-- 4. 兩位總召集人：這則事件也掛到徐國勇、邱義仁的人物頁（已跑過上面幾段的，只跑這段即可）
insert into public.fac_relations (event_id, from_person, to_person, polarity, detail)
select e.id, p.id, null, 'unclear', null
from public.fac_events e
join public.fac_people p on p.party = 'DPP' and p.name in ('徐國勇', '邱義仁')
where e.source_url = 'https://www.storm.mg/article/11189366'
  and not exists (select 1 from public.fac_relations r where r.event_id = e.id and r.from_person = p.id);
