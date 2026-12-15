-- 2026-12-15：縣市黨部主委納入頭銜（依 2026-05-24 民進黨 22 縣市黨部主委改選結果，中央社／聯合報）。可重複執行。
-- 頭銜多個職位一律用「・」分隔，例如「立委・高雄市黨部主委」。

-- 1. 民進黨人物的頭銜：頓號「、」統一改成「・」
update public.fac_people set role = replace(role, '、', '・'), updated_at = now()
  where party = 'DPP' and role like '%、%';

-- 2. 現任縣市黨部主委（名單內有的人）
update public.fac_people set role = '立委・高雄市黨部主委', updated_at = now()
  where party = 'DPP' and name = '黃捷';
update public.fac_people set role = '立委・新北市黨部主委', updated_at = now()
  where party = 'DPP' and name = '蘇巧慧';

-- 3. 郭國文：2026-05 台南市黨部主委改選以 38 票之差敗給台南市議會副議長林志展，已非主委
update public.fac_people
  set role = '立委',
      note = '新系。2024–2026 任民進黨台南市黨部主委；2026-05 改選以 38 票之差敗給林志展（報導稱台南「賴系內戰」）。',
      career = replace(career::text, '{"title": "民進黨臺南市黨部主委", "period": "2024–"}', '{"title": "民進黨臺南市黨部主委", "period": "2024–2026"}')::jsonb,
      updated_at = now()
  where party = 'DPP' and name = '郭國文';

-- 4. 其他 20 位縣市黨部主委（新增；派系是 Claude 依報導／維基百科寫入，faction_auto = true）
insert into public.fac_people (name, role, party, faction, faction_auto, tags, note, career) values
('吳沛憶', '立委・台北市黨部主委', 'DPP', '英系', true, '{縣市黨部主委,太陽花世代}', '2026-05 黨部主委改選由英系推派，同額當選（今周刊、中時；維基百科亦載英系）。', '[{"period": "2026–", "title": "民進黨臺北市黨部主委"}, {"period": "2024–", "title": "立法委員（第11屆）"}, {"period": "2018–2024", "title": "臺北市議員"}, {"period": "2017", "title": "民主進步黨發言人"}, {"period": "2016–2020", "title": "民進黨台灣民主學院主任"}]'::jsonb),
('張火爐', '桃園市黨部主委', 'DPP', '新潮流', true, '{縣市黨部主委}', '2026-05 改選擊敗前立委湯蕙禎。派系依維基百科分類「新潮流系」（正文未寫）。', '[{"period": "2026–", "title": "民進黨桃園市黨部主委"}, {"period": "2018–2022", "title": "民進黨桃園市黨部主委"}, {"period": "2014–2018", "title": "桃園市議員"}, {"period": "?–?", "title": "桃園縣議員"}, {"period": "?–?", "title": "楊梅鎮民代表"}]'::jsonb),
('許木桂', '台中市黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。曾任台中市黨部評委會召集人。來源未列派系。', '[{"period": "2024–", "title": "民進黨臺中市黨部主委（2026 連任）"}]'::jsonb),
('林志展', '台南市議會副議長・台南市黨部主委', 'DPP', null, true, '{縣市黨部主委,賴系}', '2026-05 改選以 38 票之差擊敗現任主委郭國文；今周刊稱兩人「都是總統賴清德嫡系」，屬「賴系內部的競爭」。2022 正副議長賄選案已判無罪定讞（維基百科）。', '[{"period": "2026–", "title": "民進黨臺南市黨部主委"}, {"period": "2022–", "title": "臺南市議會副議長"}, {"period": "2014–", "title": "臺南市議員"}, {"period": "?–?", "title": "民進黨臺南市議會黨團總召、幹事長、書記長"}]'::jsonb),
('邱嘉進', '宜蘭縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。來源未列派系。', '[]'::jsonb),
('蘇仁鑑', '新竹縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任）。聯合報分析將新竹縣與賴系、民主活水、綠色友誼並列為親賴陣營，但未寫其派系。', '[]'::jsonb),
('陳詩弦', '苗栗縣黨部主委・苗栗縣議員（候任）', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。來源未列派系。', '[{"period": "2026–", "title": "苗栗縣議員（候任）"}, {"period": "2024–", "title": "民進黨苗栗縣黨部主委"}, {"period": "2018–2022", "title": "頭份市民代表"}]'::jsonb),
('謝翠屏', '彰化縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任）。來源未列派系。', '[]'::jsonb),
('吳棋楠', '南投縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任）。來源未列派系。', '[]'::jsonb),
('江宗保', '雲林縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任；4 月登記時原列蔡永富）。來源未列派系。', '[]'::jsonb),
('何嘉恒', '嘉義縣黨部主委', 'DPP', '英系', true, '{縣市黨部主委}', '前民雄鄉長。2026-05 由英系推派，擊敗前議員黃嘉寬（今周刊）。', '[{"period": "2026–", "title": "民進黨嘉義縣黨部主委"}, {"period": "?–?", "title": "民雄鄉長"}]'::jsonb),
('徐富癸', '立委・屏東縣黨部主委', 'DPP', '新潮流', true, '{縣市黨部主委}', '2026-05 同額當選（新任）。派系依維基百科分類「新潮流系」（正文未寫）。', '[{"period": "2026–", "title": "民進黨屏東縣黨部主委"}, {"period": "2024–", "title": "立法委員（屏東縣第二選區）"}, {"period": "2024–2026", "title": "民主進步黨中執委"}, {"period": "2020–2023", "title": "屏東縣政府民政處長"}]'::jsonb),
('陳景豊', '花蓮縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任）。來源未列派系。', '[]'::jsonb),
('張鈺晨', '台東縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。來源未列派系。', '[]'::jsonb),
('盧長在', '澎湖縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 擊敗許國英，第三度當選主委。來源未列派系。', '[{"period": "2026–", "title": "民進黨澎湖縣黨部主委"}, {"period": "2024–2026", "title": "民進黨澎湖縣黨部主委"}, {"period": "2018–2022", "title": "民進黨澎湖縣黨部主委"}]'::jsonb),
('林明智', '基隆市黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。來源未列派系。', '[]'::jsonb),
('施乃如', '新竹市議員・新竹市黨部主委', 'DPP', null, true, '{縣市黨部主委,施家班}', '2026-05 同額連任。屬新竹市地方派系「施家班」（維基百科），未列民進黨派系。', '[{"period": "2024–", "title": "民進黨新竹市黨部主委（2026 連任）"}, {"period": "2014–", "title": "新竹市議員"}]'::jsonb),
('黃大祐', '嘉義市黨部主委', 'DPP', null, true, '{縣市黨部主委,黃家班}', '2026-05 以現任主委身分擊敗市議員參選人許明對連任；今周刊稱其為「黃家班」。來源未列民進黨派系。', '[]'::jsonb),
('游騰弘', '金門縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額當選（新任）。來源未列派系。', '[]'::jsonb),
('李哲宇', '連江縣黨部主委', 'DPP', null, true, '{縣市黨部主委}', '2026-05 同額連任。來源未列派系。', '[]'::jsonb)
on conflict (name) do nothing;

-- 5. 原有人物的補充
-- 黃捷：今周刊稱「由新生代立委黃捷代表湧言會競選主委」。只在派系仍是 Claude 寫的「無派系」時才改
update public.fac_people set faction = '湧言會', faction_auto = true, updated_at = now() where party = 'DPP' and name = '黃捷' and faction is null and faction_auto;
-- 黨部主委標籤（方便篩選）
update public.fac_people set tags = tags || '{縣市黨部主委}'::text[], updated_at = now() where party = 'DPP' and name in ('黃捷', '蘇巧慧') and not ('縣市黨部主委' = any(tags));
-- 郭國文：今周刊稱他與林志展「都是總統賴清德嫡系」
update public.fac_people set tags = tags || '{賴系}'::text[], updated_at = now() where party = 'DPP' and name = '郭國文' and not ('賴系' = any(tags));
-- 林錫耀（dpp-people.sql 補充三）的派系也是 Claude 寫的
update public.fac_people set faction_auto = true where party = 'DPP' and name = '林錫耀' and faction = '新潮流';
