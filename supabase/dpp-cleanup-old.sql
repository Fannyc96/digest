-- ⚠️ 只在確認民進黨頁面（dpp_people、dpp_events）資料都正確之後才執行。
-- 刪掉留在國民黨資料表（fac_*）裡的民進黨舊資料。刪了就救不回來。
-- 牽涉這些人物、事件的 fac_relations、fac_ties 會由資料庫一起刪掉（on delete cascade）。

delete from public.fac_events where party = 'DPP';
delete from public.fac_people where party = 'DPP';
