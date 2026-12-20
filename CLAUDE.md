# 未來事件追蹤 — 給 Claude 的專案說明

把國際、兩岸、國防、經貿等未來事件，依分類排在時間軸上。手機優先。
網址：https://fannyc96.github.io/digest/（repo 2026-12-20 由 `events` 改名為 `digest`，舊網址失效）

## 規格出處（以這些為準）
- `SPEC.md`：所有需求。**開頭有 2026-11-21 的變更：不需要登入、沒有管理者，任何人都能新增／編輯／刪除／審核。**
  SPEC 裡寫「只有管理者看得到」的地方，一律當成「所有人都看得到、都能用」。
- `prototype-mobile.html`：已定案的手機版原型。這是設計工具的格式，不能直接執行：版面看 `<x-dc>`，排列邏輯看 `<script data-dc-script>` 的 `renderVals()`。
- `seed.sql`：資料表、RLS（開放權限）和 43 筆初始資料。`supabase/open-access.sql` 只用在「已經跑過舊版 seed.sql」的專案。
- 自動搜尋：見 SPEC 第 8 節開頭的變更說明（用訂閱額度、按鈕觸發、不排程）。

## 指令
```bash
npm install
npm run dev      # http://localhost:5173/digest/（需要 .env.local）
npm test         # Vitest 單元測試
npm run build    # tsc 型別檢查 + vite build → dist/
npm run search:export   # 自動搜尋用（需要 Node 22+、SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY）
npm run search:import   # 另需 TODAY=YYYY-MM-DD
```

## 技術與架構
- Vite + React 18 + TypeScript（strict），不用路由套件、不用狀態管理套件。`App.tsx` 用 `useState` 管所有畫面狀態。
- **網址**：時間軸 `/digest/`、國民黨 `/digest/kmt/`、民進黨 `/digest/dpp/`（待審核、人物頁、派系頁沒有自己的網址）。清單只寫在 `src/lib/routes.ts`；`useTab` 用 History API 同步網址與分頁標題；`vite.config.ts` 的 `pagePerRoute` 在 build 時替每頁各產生一個 `index.html`，直接開網址才不會 404。
- **圖示**：`public/favicon.png`（瀏覽器分頁，透明底）、`public/apple-touch-icon.png`（手機主畫面，深色底 褐返 #08192D（使用者指定，不要調亮）、圖案佔 60%、純黑陰影）。原圖是 Flaticon 的 round-table（1535032），外框原有的三個缺口已補成連續黑框，不要直接換回原圖。換圖示時把 `index.html` 的 `?v=` 加 1，避免手機用到快取的舊圖。
- Supabase：前端只用 anon key，權限全靠 RLS。`src/lib/api.ts` 是唯一碰資料庫的地方；寫入成功後呼叫 `reload()` 重抓全部資料（不做樂觀更新）。
- 部署：push 到 `main` → `.github/workflows/deploy.yml`（測試 → build → GitHub Pages）。Vite `base` 在 Actions 上自動取 repo 名稱（`GITHUB_REPOSITORY`），本機預設 `/digest/`。repo 再改名：Rename → 手動執行 Deploy workflow → 更新 Supabase Edge Function Secret `GH_REPO`。
- 自動搜尋流程：待審核頁「立即搜尋」→ Supabase Edge Function `supabase/functions/trigger-search`（持有 `GH_DISPATCH_TOKEN`，60 分鐘冷卻）→
  `.github/workflows/auto-search.yml`（三段）：`prepare` 匯出既有事件 → `search` 是 6 個分類的 matrix（各自一個 claude-code-action，`--model sonnet`，訂閱 token，
  只允許 WebSearch/WebFetch/Read/Write/Edit，最多同時 3 個，一個失敗不影響其他）各產生 `candidates.json` → `import` 合併所有分類，用 `src/lib/candidates.ts` 驗證＋去重後寫入 `pending`。
  拆開跑是因為同一次執行處理 6 類時，Claude 會搜不滿、後面的分類被排擠。
  - 調整搜尋：改 `automation/search-config.json`（分類說明、每類 5–7 次搜尋、`lookaheadMonths`=2、`allowedDomains`=[] 不限網域）或 `automation/prompt.md`。手動執行 workflow 時可用輸入 `lookahead_months` 暫時改搜尋月數。
  - Edge Function 是 Deno，不在 tsconfig 範圍內；改了要到 Supabase 重新部署（JWT 驗證要關閉）。

```
src/lib/        純邏輯（不碰 React）：types、categories、dates、layout、form、candidates、api、supabase、searchTrigger
src/hooks/      useEvents、useSearchRun
scripts/        自動搜尋的匯出／匯入（tsx 執行）
automation/     搜尋設定與給 Claude 的指示；out/ 是暫存輸出（不進 git）
supabase/       open-access.sql、functions/trigger-search（Deno Edge Function）
src/components/ 每個畫面一個元件；cardStyle.ts 放卡片樣式
src/styles/global.css  所有 CSS；SPEC 第 3 節的中性色是 CSS 變數
```

## 慣例
- **候選事件的驗證與去重只寫在 `src/lib/candidates.ts`**，改規則要一起改 `candidates.test.ts`。
- 更新建議：`update_of` 欄位；判斷變更欄位用 `candidates.ts` 的 `diffFields`／`planUpdates`（審核頁紅字也用同一個 `diffFields`）；核准走 `api.applyUpdate`。
- 搜尋：`src/lib/search.ts`（純函式）＋ `SearchSheet`，範圍有「目前畫面／全部未來事件／含過去一年」。入口在 ⋯ 選單。
- **資料只保留一年**：開頁時 `useEvents` 呼叫 `api.purgeOlderThan(retentionCutoff(today))`，刪掉結束日早於一年前的事件（所有狀態，含 dismissed）。
- 開頁預設是**月面板**（`App.tsx` 的 scale 初始值）。電腦版（≥ 768px）月面板的卡片最前面顯示星期，例如「（一）KMT 副主席訪中」、多日「（二）－（三）」（`dates.ts` 的 `weekdayTag`、`.card-date`，手機隱藏；大致日期與超過 7 天不標）。
- 只有雙週面板標出今天那一欄（欄標題主色底＋整欄灰底框線）；月、年不標，但年面板仍自動捲到今天附近。
- 底部工具列：‹ 標題 › ／雙週月年／漏斗 只看重要（`FilterIcon` 切換，開啟時主色實心）／待審核／⋯。⋯ 選單由上到下：圖例、搜尋事件、每週分析（`OptionsMenu` 的 `DOC_URL`）。
- 貼網址匯入：`src/lib/urls.ts`（抓網址）＋ `UrlSheet` → Edge Function `kind: 'urls'` → `.github/workflows/url-import.yml`（指示在 `automation/url-prompt.md`，匯入共用 `scripts/import-candidates.ts`）。網址經環境變數寫成檔案，不直接插進 prompt 或 shell。
- **排列規則只寫在 `src/lib/layout.ts`**（細條、兩排卡片、+N、切斷），改規則時要一起改 `layout.test.ts`。
- 細條門檻：年視圖 > 90 天（`YEAR_BAND_MIN_DAYS`），雙週／月 > 範圍一半；合併細條中第一件以外的事件會算進 +N。
- 排序比較函式是 `layout.ts` 的 `compareEvents`（手動 `manual_rank` → 非例行優先於 `routine` → 重要 → 明確日期 → 已確定 → 開始日 → 長度）。`routine` 目前只能用 SQL／API 設定，表單沒有這個選項，卡片排與清單都用它。手動排序在 `EventList`（+N 清單長按拖曳，觸控用原生 touch 事件＋`passive:false` 才能擋捲動）→ `api.setManualOrder`。
- 年視圖＝`dates.ts` 的 `windowOf('year')`：anchor 所在月份起 12 個月（今天 2026/12 → 2026/12–2027/11）；`columnOf` 以起始月為 0 連續計算。電腦版（可視寬 ≥ 768px）雙週與年都剛好填滿寬度（`Timeline` 用 ResizeObserver），手機每欄 104px 左右捲動。
- 日期一律用 `YYYY-MM-DD` 字串，轉 Date 用 `parseDate()`（本地午夜），不要用 `new Date('2026-11-21')`（會變成 UTC）。「今天」以裝置本地時間為準。
- 分類的順序與顏色只在 `src/lib/categories.ts`；中性色在 `global.css` 的 `:root`。顏色都取自 nipponcolors.com。
- +N 一律用該分類主色（不再因含重要事件變黑）；圖例寫「所有事件」，點 +N 會列出該欄所有事件。
- 卡片框線：粗細看重要性（重要 2px 粗框、一般 1px），線型看確定與否（確定實線、未確定虛線）。
- 樣式：固定的東西寫 class，依資料變動的值（grid-column、分類色）才用 inline style。
- 範圍有「雙週｜月｜年」（見 SPEC 4.1 的變更）。`Scale = 'week'` 是雙週（`WEEK_SPAN`，兩週之間有 `.week-divider`）；`'month'` 是 4 週、一欄一週（`MONTH_WEEKS`，`columnOf` 以週計，手機也填滿）；`'year'` 是滾動 12 個月。
- 尺寸照原型：雙週／年每欄 104px、分類標籤 30px、頂部列 52px、欄標題 34px。
- 6 個分類列平分畫面高度，永遠不垂直捲動；卡片排 `minmax(26px, 38px)`，畫面高度 ≤ 805px 時卡片文字只顯示 1 行。
- **主色 `--primary`（暫定 #77969A）**：所有主要按鈕（儲存、編輯、立即搜尋、核准、回到今天）、所有選中狀態（表單 chip、雙週／年、小日曆）、右下 ＋、開關、「今天」欄、連結。不要再寫死其他強調色。
- 底部工具列的日期標題沒有向下箭頭圖示（點標題仍會開小日曆）。
- 頁首（底部的 TopBar、待審核標題列）底色是白練 `--page`。Stakeholder 標籤（事件詳情、待審核卡片一致）：白底＋2px 分類淺色框線。
- 表單：欄位標題、輸入、按鈕文字都是 14px（粗體的維持粗體）；必填欄位加黑色 `*`。為避免 iPhone 點輸入框自動放大，viewport 設了 `maximum-scale=1`。
- **頁首在畫面最下面**（時間軸的 TopBar、待審核頁的標題列都是），含 iPhone 底部安全區；小日曆與 ⋯ 選單從底部往上彈出，＋按鈕與 toast 位於頁首之上。待審核頁的「回時間軸」在標題列右邊，用時間軸圖示（`TimelineIcon`）。
- 底部面板（詳情、表單）的兩個按鈕：一左一右，各約半寬的 60%。
- 詳情：分類名稱用分類主色＋粗體；標題下的 tag 只顯示「未確定」（透明底虛線框）與「重要」（分類淺色底）；資料只列日期（只有 date_label）、地點、備註（無框）。
- 表單的日期用自製的 `DateField`（左右換月、週一開頭），不要用 `<input type="date">`（瀏覽器內建選擇器無法客製）。
- 刪除前一定要先確認（`ConfirmDialog`）。
- UI 文字用繁體中文。
- **金鑰不進 git**：`.env.local` 已被 ignore；GitHub 上用 repo Secrets `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。`SUPABASE_SERVICE_ROLE_KEY`、`CLAUDE_CODE_OAUTH_TOKEN` 只能放在 GitHub Secrets；`GH_DISPATCH_TOKEN` 只放在 Supabase Edge Function Secrets。這些絕不能出現在前端。

## 派系分頁（國民黨）
- 入口：⋯ 選單「國民黨派系」→ `FactionPage`（人物／事件／關係圖三個分頁、標籤篩選）→ `PersonView`（背景＝標籤＋文字、經歷、相關事件）。
- 事件**沒有一句話摘要**：摘要就是一或多筆「誰 → 對象（傾向）細節」，箭頭兩邊都可以多人。資料表一列一對人（`normalizeEvent` 展開成「誰 × 對象」），畫面與編輯表單用 `groupRelations` 合回去。資料表的 `summary` 欄位保留舊資料但不再使用。
- 國民黨／民進黨派系頁右下角是 ⋯（`NavMenu`）：時間軸、國民黨派系、民進黨派系（目前頁面用主色、不能點）、每週分析。頁面元件收 `onGo(tab)`。
- 派系頁有自己的 ＋（新增派系事件）；`App.tsx` 在派系頁不顯示時間軸的 ＋（會疊在上面）。
- 經歷 `career` 是 jsonb `[{period, title}]`，表單一行一筆「期間｜職位」（`parseCareer`／`careerText`）。
- 關係圖 `RelationGraph`：用 **Cytoscape.js ＋ cytoscape-cola**（使用者要「像 ECharts force graph」）。可選全部／近 1 年／6 月／3 月，`graphOf` 算期間內的點與邊；起始位置用 `forceLayout`（陣營／派系定錨、同標籤相吸），再交給 cola 即時模擬（邊長：正向 70、未明 130、負向 190），拖完一個點會再鬆弛一次。點人＝只亮自己與相連的人（`.faded`），上方資訊列有「人物頁」按鈕；點空白處取消；「置中」按鈕重新 fit。不再畫模糊雲。`src/cytoscape-cola.d.ts` 是 cola 的型別宣告。
- 資料表在 `supabase/factions.sql`（`fac_people`、`fac_events`、`fac_relations`），要在 Supabase SQL Editor 手動執行。和時間軸 `events` 分開，**永久保留，不受一年清除影響**。權限全開（使用者的決定）。
- 關係只存傾向 `positive / negative / unclear`（正向／負向／未明），細節（聲援、反對、合作…）是自由文字 `detail`；`to_person` 為 null＝只牽涉一個人。新聞網址必填。
- 國民黨的純邏輯（驗證、搜尋、統計、關係圖排版）只寫在 `src/lib/factions.ts`，改規則要一起改 `factions.test.ts`。統計：同一事件同一對人只算一次，未明不計。
- 傾向配色：正向藍 #006284、負向橘 #C7802D（負向另加虛線），是語意色，不算違反「只用主色」。
- **長期關係** `fac_ties`（師徒、親屬、舊部屬、盧媽三子…）：不屬於任何新聞事件，在人物表單編輯（`saveTies` 先刪掉牽涉此人的全部再寫回），關係圖不論期間都納入（可關閉「含長期關係」），一筆抵 `TIE_WEIGHT`（3）次新聞互動。
- **陣營**：陣營本身寫在 `factions.ts` 的 `CAMPS`（目前左＝鄭麗文、右＝盧秀燕，用領袖姓名對人），換陣營改這裡。`fac_people.camp` 是手動指定（null＝自動推估；`zheng`／`zheng:lean`／`lu`／`lu:lean`／`swing`／`none`）。`estimateCamp` 只看和「領袖＋手動設為核心的人」的互動（避免互相推估繞圈）：沒互動＝未表態、對兩邊都有正向＝游離、淨分領先 ≥ 3 核心、> 0 偏向。
- 關係圖依陣營定錨起始位置（`anchorOf`：核心 0.15／0.85、偏向 0.33／0.67、游離中間、未表態下方）；節點顏色核心＝陣營色、偏向＝淺色＋陣營色框、游離＝主色、未表態＝灰。陣營色（鄭 #986DB2、盧 #51A8DD，使用者指定；淺色／底色由主色混白算出；文字與標籤用 `ink`（較深一點：鄭 #8D65A6、盧 #377296））是語意色。
- **重要性** `fac_people.tier`：1–4 手動指定；null＝依職位自動（`autoTier`：位階在黨團幹部以前（含）＝第三層、立委以後（含前任、其他）＝第四層；`tierOf` 綜合兩者）。拖到第三、四層時若剛好等於自動結果就存 null。人物分頁依層級分四區（第一～第四層），每區都是同一種人物卡（同大小、有陰影；姓名、職位、標籤；整張卡淡底色＋右上角陣營標籤，配色在 `CAMPS` 的 `tint`／`paleTint` 與 `FactionPage` 的 `cardLook`）。順序（`sortPeople`）：層級 → 手動 `sort_order`（`PersonCardGrid` 長按拖曳：卡片之間出現插入線、可拖到另一層＝改 tier（`api.movePersonTier`）、拖到上下緣自動捲動、空的層拖曳中才出現；落點邏輯是 `dropSpot`；每層都有「重設排序」，沒手動排過時停用；搜尋或篩選標籤時不能拖）→ 職位位階 `roleRank`（`ROLE_RANKS` 依職位文字關鍵字，中常委也看標籤；順序：總統 → 副總統 → 黨主席 → 行政院長 → 六都市長 → 副主席 → 秘書長 → 立法院長 → 政黨（職位填「政黨」，如民眾黨）→ 其他縣市長 → 部會首長 → 黨團幹部 → 立委 → 黨務主管 → 議長 → 中常委 → 議員 → 前任（使用者指定）；「候選人」先去掉不算、當選人算；秘書長只算黨／總統府／行政院的；黨內委員會主委＝「黨務主管」排在立委後；同位階排在一起）→ 姓名。派系分頁底色是冷色 `--fac-bg`（#F3F5F7）、底部標題列白色，不用白練（使用者決定）；關係圖第一、二層固定大圓大字且一定畫出來。
- **民進黨派系**（⋯ 選單「民進黨派系」）：**和國民黨完全分開、不連動**（使用者決定）。自己的資料表 `dpp_people`／`dpp_events`（`supabase/dpp.sql`），自己的程式：`src/lib/dpp.ts`（純邏輯，含自己一份的分層、`ROLE_RANKS`、拖曳落點、經歷解析）＋`dpp.test.ts`、`useDpp`、`api.ts` 的民進黨區段、`DppPage`／`DppPersonView`／`DppFactionView`／`DppPersonForm`／`DppEventForm`／`DppEventItem`／`DppCardGrid`。**不要 import `factions.ts`，國民黨那邊也不要 import `dpp.ts`**；改一邊不要順手改另一邊。只共用全站元件（Sheet、DateField、ConfirmDialog、Icons）和 `global.css` 的 `fac-*` 樣式。
  - **寫資料的方式**（使用者決定）：一般資料（新增／修改人物、新聞、摘要、職位）先列給使用者看，同意後 Claude 直接用 anon key 打 REST 寫入，寫完再讀回確認；刪除一律先問。只有改資料表結構（建表、加欄位）才給 SQL 請使用者在 SQL Editor 執行。
  - `fac_*` 裡還留著搬家前的民進黨舊資料（`party = 'DPP'`）；國民黨的 `fetchFactions` 一律只讀 `party = 'KMT'`。使用者確認新頁面沒問題後才跑 `supabase/dpp-cleanup-old.sql` 刪掉舊資料（要先問）。`supabase/dpp-people.sql`、`dpp-careers.sql` 等舊檔是寫進 `fac_*` 的歷史紀錄，不要再跑；**之後用 SQL 寫民進黨資料一律寫 `dpp_people`／`dpp_events`**。
  - 沒有陣營、沒有關係圖、沒有長期關係、沒有事件分頁（使用者決定）。`dpp_people.faction`（null＝無派系／不明）；預設派系與顏色在 `dpp.ts` 的 `DPP_FACTIONS`：**派系相關顏色只用 nipponcolors.com 上有的色**（使用者決定）。每派系有主色 `color` 與深色 `ink`（都是網站色），其他色在 `DPP_COLORS`；人物卡底色＝主色 12% 透明疊在胡粉上（網站沒有夠淡的色），不要再用 mixHex 調出新色，表單也能直接輸入新派系（用主色）。人物頁依派系分區（`groupByFaction`），**分層在派系內**；人物卡右上角是派系標籤、底色是派系淺色。手機（< 768px）民進黨人物卡一列四張（`.dpp-pcards`，只套民進黨）：派系標籤縮成右上角色點（自動＝虛線空心）、不顯示標籤列、職位最多兩行。
  - 新聞：一句話摘要（必填）。**一則新聞只放在一個頁面**：`dpp_events.faction`（派系頁）或 `person_id`（人物頁，人刪掉新聞一起刪），兩者都 null＝只在事件列表；各頁面互不連動，同一篇新聞要放多頁就各存一列。**民進黨分頁只有人物表，沒有事件分頁**（使用者決定），人物表不顯示 ＋（新聞只從派系頁或人物頁新增，＋ 預設放在那一頁）；表單的「放在哪一頁」是下拉選單（`ownerKeyOf`：`f:派系`／`p:人物 id`），用來把放錯頁的新聞移走。
  - 派系頁 `DppFactionView`：人物表的派系標題（「派系頁 ›」）或人物頁的派系標籤點進去；派系新聞（`factionEvents`）＋成員（依層級，不能拖曳）。
  - 派系旁標「親賴？／非賴？」（使用者的判斷，問號＝推測）：`DPP_FACTIONS` 的 `lai`。親賴？＝正國會、民主活水、綠色友誼連線、湧言會；非賴？＝英系、蘇系、陳亭妃系統；新潮流、陳其邁系統不標。
  - 派系只依有出處的資料填，查不到的放無派系並在備註說明。預設派系清單依 2026-07 全代會的派系分布。
  - `dpp_people.faction_auto`：true＝派系是 Claude 依網路資料寫入、使用者還沒確認（卡片與人物頁顯示虛線「自動」標記）。使用者在表單改派系或按「確認」就變 false。**Claude 之後用 SQL 寫入或修改派系時，一律同時設 `faction_auto = true`**；不要動使用者已確認（false）的派系。
  - `ROLE_RANKS` 的「部會首長」會吃到「黨部主委」（例如「立委・高雄市黨部主委」被當成部會首長、自動分到第三層）：**使用者決定民進黨這邊不修**（國民黨那邊已修，兩邊各自一份）。
  - 搬家已完成（`dpp.sql`、`dpp-cleanup-old.sql` 都已執行，`fac_*` 裡沒有民進黨資料了）。
- 還沒做：貼網址讓 Claude 擷取關係（走待審核）。

## 已知取捨
- 權限完全開放：任何知道網址的人都能改或刪資料（使用者的決定）。
- `dismissed` 的事件 API 讀得到（RLS 的 SELECT 必須開放，否則「略過」會被擋），但網站 `fetchEvents` 只抓 approved / pending；自動搜尋用它去重。
- 待審核卡片不顯示新聞摘要（資料表沒有這個欄位，使用者決定不加）。
- 「立即搜尋」任何人都能按（使用者的決定），只靠「進行中不能按、60 分鐘冷卻」限制用量。
- `CLAUDE_CODE_OAUTH_TOKEN` 綁定使用者個人的 Claude 訂閱，搜尋會占用訂閱的使用額度。

## 進度
- [x] 第 1 步：專案骨架、Supabase、GitHub Pages 部署
- [x] 第 2 步：時間軸（週／月／年、小日曆、⋯ 選單、詳情、清單）
- [x] 第 3 步：新增、編輯、刪除（不做登入）
- [x] 第 4 步：待審核頁
- [x] 第 5 步：自動搜尋（按鈕觸發、訂閱額度，見上）
- [ ] **第 6 步（下一步）**：電腦版（寬螢幕欄寬平均分配、詳情與表單改成右側 420px 抽屜、頂部列加「新增事件」文字按鈕）與 PWA
