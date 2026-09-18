## MY DEALS ↔ COMMUNITY：選擇性分享與品牌討論

私人邀約／評估下方新增輕量「社群交流參考」，顯示同品牌真實公開討論數，並可前往合作與報價分類。沒有討論時可僅帶入品牌詢問社群；選擇分享經驗則進入既有貼文編輯器，核對、編輯並勾選要分享的條件後才發布。私人原文、聯絡資料、評估與備註不會自動帶入，沒有來源案件公開關聯。兩個主區域維持獨立。

**尚未部署或操作正式資料庫。** 完成 007–011 後，上線前執行根目錄 [012_deal_community_context.sql](012_deal_community_context.sql)，與 `migrations/012_deal_community_context.sql` 相同。僅增加公開品牌名稱比對函式／索引及 RPC 行為，不新增品牌實體、來源案件欄位或變更資料。完整變更與隱私驗證見 [docs/deal-community-integration.md](docs/deal-community-integration.md)。

## Round 2：活動參與意願與一起創作

活動頁與活動討論新增 Interested／Going，可切換或移除，並顯示真實計數及主動公開狀態的創作者暱稱、本次 UGC／KOC／KOL 角色。舊有興趣紀錄保留計數，重新選擇前不公開會員名單。

從活動可以尋找共創貼文、建立已連結活動的共創貼文，以及查看／分享活動經驗。沿用既有貼文、留言與活動資料，不新增私訊、追蹤、好友邀請或配對系統。

**尚未部署、尚未執行正式資料庫增補。** 完成 007–010 後，上線前執行根目錄 [011_event_participation.sql](011_event_participation.sql)（與 `migrations/011_event_participation.sql` 相同）。完整變更與驗證見 [docs/community-round2.md](docs/community-round2.md)。

## Round 1：MY DEALS 與 COMMUNITY

MY DEALS 保留私人邀約、條件、評估與決策流程；COMMUNITY 使用既有貼文與留言，整理為「合作與報價」「活動與機會」「一起創作」「活動經驗」四個用途。活動經驗沿用原心得分類，角色與活動欄位不另建系統。

**尚未部署、尚未執行正式資料庫增補。** 已完成 007–009 的環境，上線前執行根目錄 [010_community_structure.sql](010_community_structure.sql)（與 `migrations/010_community_structure.sql` 相同）。僅擴充分類限制，不更新或刪除既有資料。完整路由、相容性與驗證方式見 [docs/community-round1.md](docs/community-round1.md)。

以下是歷史版本紀錄；目前 Community 入口及範圍以 Round 1 為準。

## 活動共創與私人合作評估（前版）

活動成為固定交流中心：提出點子、找同行／互拍／共創夥伴，再留下作品與心得。活動可連結私人案件，記錄個人目標、預計投入時間與創作回顧；金錢條件與原報價評分保持獨立，私人資料不會自動公開。UGC／KOC／KOL 保留為次要、選填的角色資訊。

**部署前手動執行 `migrations/009_event_collaboration.sql`（須先完成 007、008）。** 完整 `all2.sql` 與增補包已更新；本次未操作正式資料庫或發布網站。功能與驗證說明見 [docs/event-collaboration.md](docs/event-collaboration.md)。

## 交流角色與品牌活動篩選

新增 UGC（內容製作）、KOC（親身體驗）、KOL（專業與影響力）角色標籤。每篇貼文／留言可複選或不標示，明示本人自述；不依粉絲數分級。分類標準、例子與參考來源見 [docs/creator-roles.md](docs/creator-roles.md)。

可按品牌、活動名稱、線下／線上形式與發文者角色找貼文，進入討論後再篩選留言者角色。舊內容不自動補標籤。

**已執行 007 的環境，部署前手動執行 `migrations/008_creator_roles.sql`。尚未建立交流功能則依序執行 007、008。** 完整 `all2.sql` 與管理增補包已包含兩者，建置不會執行 SQL。

## 創作者交流：貼文、活動與心得

- 新入口 `/community/discussions` 供所有已登入且啟用的會員閱讀與發文；原 `/community` 好友留言維持好友限定。
- 三類貼文：合作與報價、活動分享與同行、參加後心得。活動／心得可附日期、城市或線上、主辦方與 HTTP(S) 連結。作者可以編輯原活動補上心得，也可改為心得分類。
- 支援留言、刪除自己的留言、活動有興趣／取消、作者編輯／刪除貼文。內容以純文字顯示；有興趣不是正式報名，也不公開參與者名單。
- 會員可檢舉整串貼文（原因可指出有問題的留言）。管理員於 `/admin/community` 查看檢舉，選擇隱藏整串貼文或保留並結案；支援環境變數管理員。刪除與隱藏使用狀態標記，資料不會立即物理清除。
- **既有資料庫先手動執行 `migrations/007_creator_forum.sql`，再部署程式。** 新建專案的完整 `all2.sql` 已包含此增補。建置不會執行 SQL；沒有連線或修改正式資料庫。
- 增補可重跑，建立四張啟用 RLS 的表與 service-only RPC。會員身分由 Worker 驗證後綁定；不開放會員直接讀寫資料表。檢舉人身分與檢舉內容僅管理員可讀。
- 驗證：`npm run check`；Vite 啟動後執行 `node tests/forum-ui.mjs`（模擬 API）；`node tests/forum-db.mjs` 僅限獨立本機 PostgreSQL `127.0.0.1:55441`，增補與測試資料在交易結束回滾。

## 會員密碼改為 member_requests（本次更新）

- 手動在 Supabase SQL Editor 執行完整 `all2.sql`，再部署程式。舊版資料庫增補按鈕不包含這次密碼與登入結構。
- 會員密碼存在 `public.member_requests.password_hash`，使用 pgcrypto bcrypt（cost 12）；不保存明文。`password_changed_at` 記錄更新時間。密碼至少 12 個字元且 UTF-8 編碼不得超過 72 bytes。
- 新增會員、帳號／Email 登入、修改密碼、登入續期、登出、重設信均使用本地資料表，不呼叫 Supabase Auth 帳號或密碼 API。Supabase 繼續提供 PostgreSQL、Data API 與 Storage。
- 新增會員表單需設定初始密碼，建立不再依賴 Brevo。忘記密碼與郵件重寄仍需 Brevo。
- 執行 SQL 會保留既有會員 UUID 與業務資料，解除新增會員對 `auth.users` 的外鍵依賴；只在尚無本地密碼時，匯入既有會員的 bcrypt 雜湊。已存在的本地密碼不會被覆蓋。沒有可匯入密碼的會員須由管理者設定密碼或申請重設信。
- 沿用既有 `SUPABASE_SECRET_KEY` 供後端存取資料庫，不需要新增簽章金鑰。`SUPABASE_JWKS_URL` 保留原設定名稱；它屬於 Supabase 簽發 JWT 的驗證設定，本地會員工作階段不會使用它。
- `member_sessions` 保存隨機 access／refresh token 的 SHA-256 雜湊及期限；`member_password_tokens` 保存一次性重設 token 雜湊。Worker 驗證 session 與啟用狀態後，以受限資料存取介面強制套用目前會員 owner_id；一般會員不能操作管理資料表或傳入別人的 owner。決策保存使用 service-only RPC 維持交易與關聯檢查。資料表既有 RLS 保留作為直接 API 存取的限制；本地 token 不會傳給 Supabase 當 JWT 使用。改密碼會撤銷舊 sessions 與重設連結。
- 驗證：`npm run check`；`node tests/admin-ui.mjs`（本機 Vite + 模擬 API）；`node tests/local-auth-db.mjs` 僅適用於獨立測試 PostgreSQL 的 127.0.0.1:55441，不讀取 .env、不連正式 Supabase。

以下保留先前版本說明；涉及 Supabase Auth 登入、邀請建帳或 JWKS 的內容，以本節與目前程式為準。

# Counter

## 本次更新：整合 b1 與 c1

公開首頁 `/`（也支援 `/index.html`）介紹合作整理、歷史比較、決策留存與結果回顧，並提供會員登入與管理者登入。案件頁可就地建立品牌、設定報價基準、確認合作條件、引用過往案件並說明原因；保存決策時由資料庫記錄當時情境、規則與條件版本。工作台先呈現待辦，評分作為輔助；關鍵資訊未確認時不提供直接接受的建議。

### 手動建立或升級資料庫

1. 在目標 Supabase 專案的 SQL Editor 貼入根目錄 **`all2.sql` 的完整內容**執行。既有專案請先保留備份。
2. 空白 Supabase 專案會建立基礎表與執行環境；已有本專題 `all.sql` 結構的專案以 `ALTER TABLE` 等增補保留資料與自訂規則。整份 SQL 包在交易中，可重複執行。它不是任意第三方 schema 的轉換器。
3. 不必另外執行舊 `all.sql` 或 `001_runtime.sql`。`all2.sql` 不建立管理者帳密，也不重設既有帳號；新專案仍須依原有管理者初始化流程設定帳號及 Worker 環境參數。
4. 更新程式後，到管理頁重新檢查。原有「執行資料庫增補」按鈕只處理舊執行環境版本，**不能代替手動執行 `all2.sql`**。

本次未連線修改正式 Supabase、未發布網站。資料仍由使用者手動輸入，尚未串接 Instagram、訊息匯入或 AI；產品價值在於讓同一份合作資料持續用於比較、決策與回顧。

驗證：`npm test`（54 項）、`npm run build`、`node tests/ui-check.mjs`、`node tests/review-ui.mjs`；另以本機 PostgreSQL 16 模擬 Supabase 基礎 schema，驗證空白建置、舊版升級、重跑保留資料、決策快照、跨會員隔離與失敗重試。正式 Supabase 的登入、郵件與 Storage 整合仍須在手動建置後驗收。

依 `b1.md` 實作的品牌邀約管理平台：Vue 前端、Cloudflare Workers 後端（保留 Pages 相容設定）、Supabase Auth／PostgreSQL／Storage、Brevo API 郵件。核心評分為可解釋的規則計算，不使用 AI API。

## 手動同步 GitHub → Cloudflare Workers

**每次更新只部署程式，不初始化、重建或清空 Supabase。** 建置僅編譯前端與後端，並將指定增補 SQL 打包為後端文字；建置沒有資料庫連線，也不執行 SQL、seed、reset 或 migration。本專案不自動推送 GitHub。

目前預設支援你正在使用的 **Workers Builds**（執行 `wrangler deploy`），設定在 `wrangler.toml`：入口 `server/index.js`、靜態資源 `dist`、`ASSETS` binding、SPA 深層路由與 `/api/*` 優先交給後端。`.assetsignore` 排除 Pages 的 `_worker.js`，避免將後端 bundle 當作公開靜態檔案。

1. 自行確認變更，再手動 commit／push 到 GitHub。不要提交 `.env`、`admin.sql`、`z`、`node_modules`、`dist`；`.gitignore` 已排除它們。
2. Cloudflare Workers 的 Git 建置根目錄設為本專案根目錄。
3. Build command 可留空（Wrangler 的 `[build]` 會執行 `npm run build`）；若介面已填 `npm run build` 也可使用，只會多建置一次。
4. Deploy command：`npx wrangler deploy`（或 `npm run deploy`）。Node.js 使用 22 或 24。
5. Worker 名稱為 `content-creator-selection`，與 `wrangler.toml` 的 `name` 一致。
6. 在該 **Worker → Settings → Variables and Secrets** 設定下列環境變數。先前 Pages 的 runtime 設定不會自動搬到 Worker。`keep_vars = true` 保留控制台設定的一般變數，secrets 由 Cloudflare 管理。
7. 測試 Preview 請使用獨立測試專案的環境參數，或留空以拒絕資料操作。

本機可執行 `npm run deploy:check` 作不發布的 Wrangler 打包驗證；此命令不部署，也不執行 SQL。

若你要繼續使用 **Pages**，則選 Pages Git 專案，建置 `npm run build`、輸出 `dist`，不要使用 Workers 的 `wrangler deploy`。CLI 對應命令為 `npx wrangler pages deploy dist --config wrangler.pages.toml`。Pages 的 `_worker.js` 與 `_routes.json` 仍由建置產生。

不要將 `all.sql` 或 `admin.sql` 設為 build command、啟動鉤子或自動部署工作。本次只修正檔案與本機驗證，沒有推送 GitHub、發布 Cloudflare、修改正式 Supabase 或寄出郵件。

## 環境變數

現有 `.env` 保留原值；範例見 `.env.example`。後端使用 Cloudflare 注入的 `env`；Wrangler 本機開發會載入 `.env`。不使用硬編碼專案 URL、project ref 或金鑰。

| 名称 | 位置／用途 |
| --- | --- |
| `SUPABASE_URL` | Supabase 服務位址 |
| `SUPABASE_PUBLISHABLE_KEY` | 後端建立使用者權限 client，搭配會員 JWT／RLS |
| `SUPABASE_SECRET_KEY` | **Secret**；帳號管理、受限 RPC、Storage、HMAC 驗證碼 |
| `SUPABASE_JWKS_URL` | JWT 公鑰來源；專案需採 JWKS 可驗證的非對稱簽章 |
| `brevo_API_Key` | **Secret**；Brevo Transactional Email API |
| `brevo_Sender` | Brevo 已驗證的寄件 **Email 字串**，不是 SMTP 帳號或 JSON |
| `APP_ORIGIN` | 選填網站 origin，無尾端斜線；供來源檢查與郵件連結。未填採請求 origin |

前端只呼叫 `/api`，不讀 `.env` 或取得後端 secrets。Cloudflare 中不要建立 `VITE_` 前綴的 secret。GitHub 不需要任何 Supabase 金鑰。

## Supabase：僅手動準備一次

- **已有 `all.sql` 建置的資料庫：不要重跑 `all.sql`。** 備份並審查後，可由管理者頁面的按鈕執行 `001_runtime`，或在 SQL Editor 手動執行 `migrations/001_runtime.sql`。此 migration 增加欄位、函式與權限，保留原有業務資料及評分快照，重跑不會覆寫個人或系統設定。
- 全新空白專案：手動執行 `all.sql` → `migrations/001_runtime.sql` → 本機 `admin.sql`。如果首位管理者已建立，不需要重跑 `admin.sql`。
- migration 補上 `pic`／`photo`（不存在才新增）、圖片名額保留、驗證碼原子消耗、限流、邀約版本及會員請求。既有公開 bucket 會讓整個交易停止；先人工確認並改為私有。既有圖片物件不會被刪除。
- 關閉 Supabase 公開註冊。設定 Site URL 與 `/auth/callback` 允許網址，檢查邀請／重設連結有效期限。
- Brevo 設定已驗證寄件人與 API key。歡迎信和重設信由程式呼叫 API；Supabase `generateLink` 只產生連結，不透過 SMTP 寄送。
- migration 會收緊本專案的直接資料表及 Storage 權限。一般業務 CRUD 使用會員 JWT／RLS；圖片與管理操作使用已驗證且綁定 owner 的後端路徑。既有外部程式若直接寫入圖片 metadata，需一併改走此 API。

部署、重新整理畫面、登入與讀取報表都不會執行 SQL 建置檔。只有使用者操作新增／編輯／刪除才會異動對應資料；刪除案件有確認提示，且需先刪除其照片。

## 本機開發

```sh
npm ci
npm run build
npm run dev:api
```

另一個終端執行 `npm run dev`，開啟 `http://127.0.0.1:5173`。API 在 8788；Vite 代理 `/api`。若使用 5173 開發，將本機 `APP_ORIGIN` 設為 `http://127.0.0.1:5173`，避免代理 origin 不一致。正式環境則填正式 origin。

Wrangler 直接載入 `server/index.js`；修改後會重新建置。本機若使用真實 `.env`，操作網站會寫入其指定專案；離線瀏覽器測試則全部攔截成假資料。

## 已有流程

- 帳號或 Email 登入、六位圖片數字、五分鐘有效與一次使用、HttpOnly session、JWT 驗證、停用拒絕。
- 廠商與標籤、分類備註、案件條件與狀態、原文版本、决策草稿、合作結果。
- 五維即時評分、缺漏維度正規化、雷區排除、分幣別報酬、個人基準價與級距、偏好／風險項目、個人及管理員預設權重。
- `pic` 頭像、`photo` 案件圖（四張／每張 2,000,000 bytes）、60 秒 signed URL、上傳前驗證檔案特徵與大小。
- 管理員建立／啟停會員、歡迎信與重寄紀錄、忘記密碼與設定密碼。建帳使用 request ID，重試不重複建立會員。寄信失敗不刪除帳號。

評分細節見 `shared/scoring.js` 與 `b1.md` 第 13 節。報表每次取得新資料時重算；已開啟頁面用「更新資料」取得其他視窗／管理員的變更，未使用即時推播。

## 驗證與限制

- `npm test`：33 項測試已通過，涵蓋評分、級距、幣別、缺漏、風險、歷史排除、輸入限制、JWT 簽章／期限／audience、停用、管理員權限、跨來源請求、未設定環境拒絕及郵件失敗處理。
- `npm run build`：前端及 Worker bundle。建置不需要真實環境值，也不連線資料庫。
- `tests/database.sql`：**僅本機假資料庫使用**，檢查 RLS、權限、圖片上限、驗證碼與限流，最後 rollback 測試資料。不可拿到正式 Supabase 執行。
- 本機 `tests/preservation.sql` 已驗證 migration 重跑兩次不改動既有測試資料與自訂預設；`tests/concurrency.py` 已驗證五個並行照片請求只有四個取得名額。兩者僅限獨立測試資料庫。
- Vite 啟動後 `node tests/ui-check.mjs`：使用已安裝 Edge，測試所有頁面、登入導頁、編輯廠商、儲存案件與手機寬度。API 全部為測試攔截，沒有真實登入／寄信／Storage 寫入。
- 正式上線前仍需實際驗證 Supabase 的 JWT 簽章設定、Auth 邀請／重設、Brevo 寄件授權與 Storage 操作。本機 SQL 測試不是 Supabase Auth／Storage 服務端到端測試。
- 郵件不自動定時重試。`sending` 且回應不明時，先以 Brevo 後台查詢結果；確認未寄出後由資料庫管理者將該**單筆**工作標為 `failed` 再於後台重寄，避免誤發兩封。重試至多五次。
- 無基準價或跨幣別不提供猜測分數。History 採其他已合作案件的前四維平均，無可比較歷史為中性 50。模型不是市場行情或收入保證。

## 參考

- [Cloudflare Pages advanced mode](https://developers.cloudflare.com/pages/functions/advanced-mode/)
- [Wrangler 本機環境變數](https://developers.cloudflare.com/workers/local-development/environment-variables/)
- [Supabase generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)

## RWD 響應式介面

全站依手機、平板、桌面自適應；補充樣式位於 `src/responsive.css`。手機使用可收合導覽與單欄表單，平板重排統計卡片，寬資料表在自身容器捲動，彈窗不超過可視範圍。瀏覽器測試涵蓋 320／390／768／1024／1440px、導覽開關、換頁自動收合及彈窗範圍。此更新僅涉及前端及測試／文件，不需要 SQL 或資料庫變更。

部署模式依據：[Cloudflare Pages 遷移至 Workers](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/)。

### 部署錯誤 100324：轉址循環

不要新增 `/* /index.html 200` 的 `_redirects` 規則。Workers 已用 `assets.not_found_handling = "single-page-application"` 處理前端路由；`_redirects` 是會被平台解析的設定檔，不能只靠 `.assetsignore` 排除。此專案已移除 `public/_redirects`，重新建置後 `dist` 不含該檔案。同步 GitHub 時務必包含這次刪除。參考 [Workers SPA 路由](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)。


## 管理者 Supabase 狀態與增補按鈕

管理員登入後，左側 **Supabase 狀態** 進入 `/admin/database`。此頁不依賴 `/api/state` 的案件與評分資料；資料服務載入失敗時，管理員自動導向這裡。

- **重新檢查連線**：檢查資料表／欄位的 API 可讀性、`pic`／`photo` 是否存在且私有，以及環境變數是否設定。只讀取結構，不讀取其他會員案件、不寫測試資料、不上傳圖片。參數只顯示有無，不回傳 secret 值。
- **管理 API 檢查**：已設定管理 Token 時，加查必要函式及已套用版本。連線可讀不等同已驗證所有 CRUD；真正的權限與操作仍由應用流程驗證。
- **查看本次 SQL**：僅回傳打包的 `001_runtime`，只限已驗證的管理員。
- **執行資料庫增補**：管理員確認指定目標與 SQL 後才可按下。後端不接受任意 SQL、project ref 或檔案路徑，只接受固定版本與 SHA-256。以單一交易及 advisory lock 執行，成功記錄於私有 `counter_maintenance.applied_migrations`。相同版本重送不會重複套用；不同 checksum 的既有版本會拒絕。
- 逾時不代表沒有提交。畫面會提示先重新檢查；不會自動重送寫入。版本記錄只在交易成功時保存。

### 啟用按鈕所需參數

於 Cloudflare Worker **content-creator-selection → Settings → Variables and Secrets** 新增 **Secret** `SUPABASE_MANAGEMENT_ACCESS_TOKEN`。使用只授權此 Supabase 專案、含 Database 寫入權限的管理 Personal Access Token；不使用一般 `SUPABASE_SECRET_KEY` 代替，不提交到 GitHub、不填入前端。本機若測試同功能，才將同名變數另加到本機 `.env`；本次未修改真實 `.env`。

`SUPABASE_PROJECT_REF` 僅於自訂 Supabase 網域時需要。標準 `https://<ref>.supabase.co` 從 `SUPABASE_URL` 解析；如果同時設定的 project ref 不一致，拒絕執行。管理 API token 沒設定時，仍可做基本診斷，執行按鈕保持停用並顯示設定步驟。

參考 [Supabase 管理 Access Token](https://supabase.com/docs/guides/platform/personal-access-tokens)、[管理 API SQL 介面](https://supabase.com/docs/reference/api/v1-run-a-query)。

### 初次登入與前置條件

本頁接受 Supabase Auth 中啟用的 admin，或 `/admin-login` 的環境變數管理者登入。後者不依賴 Supabase 登入或會員驗證碼。按鈕不會執行 `all.sql`、`admin.sql`、清空資料或重設帳密。

缺少 `take_rate_limit`／`consume_challenge` 時，最新 Workers 設定會提供 `AUTH_BOOTSTRAP_LIMITER`（每 Cloudflare 節點 10 次／分鐘的備援限流），圖片數字改用原有 `login_challenges` 的原子條件更新消耗；驗證仍為一次使用。無備援 binding 時拒絕登入，不跳過限流。帳號解析函式也缺少時，可使用管理者 Email 登入。Pages 相容部署不包含此 Workers binding，請先手動套用增補再使用。

### 本次驗證

新增管理 API、權限隔離、SQL 白名單、雜湊、未知結果不重試、Secret 不外洩及 bootstrap 登入測試。瀏覽器測試包含 `/api/state` 失敗後管理員仍可進入維護頁、確認前不可執行、成功後按鈕停用及 RWD。管理 API 測試使用 mock；未以真實 Token 執行遠端 SQL。本機 PostgreSQL 已驗證包裝交易可執行且再次執行不重複套用，原有測試資料與自訂預設保留。


## 環境變數管理者登入

在 Cloudflare Worker Secrets 設定 `admin`（管理者帳號）與 `admin_pass`（密碼），大小寫須完全一致；本機使用同名 `.env` 變數。不要加上 `VITE_` 前綴，不提交真實值。設定後由登入頁點「管理者登入」，或開啟 `/admin-login`。

此入口直接比對伺服器環境變數，使用 Cloudflare 限流及一小時 HttpOnly、Secure（HTTPS）、SameSite=Strict 簽章 cookie。更換任一環境變數會使既有管理者憑證失效；登出會清除 cookie。它只開放管理功能，不建立或冒用 Supabase 會員 session，也不開放個人案件操作。

登入後先進入 Supabase 狀態頁。維護增補以保留的系統識別碼 `00000000-0000-4000-8000-000000000000` 記錄環境變數管理者。會員新增、停用、重寄及系統評分寫入，仍要求 `admin` 與 `login_accounts.username` 對應至現有且啟用的 admin profile，以保留正確的外鍵與操作者紀錄。因此請使用既有管理者帳號作為 `admin`。此方式不會自動新增、清空或重設資料庫。

## Round 5 demo golden path

Use an existing demo/test member account and fictitious brand details; never paste real private information for a public demo.

1. MY DEALS → New offer: select or create a Brand Contact inline.
2. Continue to invitation → Paste invitation → Try an example invitation → Extract. If the example names another brand, explicitly Keep the selected brand or Change it.
3. Review the extracted terms. Confirm missing information as unknown where appropriate; do not invent terms.
4. Optionally open My Context for private goals, pricing and planned hours. Evaluate, then Save and re-score.
5. Ask the community: only the brand name carries over to a Deals & Pricing draft. Write your own question; nothing publishes automatically.
6. Share experience: every term starts unchecked. Select only the intended public fields and review the public preview. Unchecking removes the field immediately. Publish only after reviewing the preview.
7. Read the resulting discussion as another test member. Private invitation text, contact information, evaluation and unselected terms must be absent.

Public duration presentation separates explicit paid-advertising non-authorization from duration. Missing duration is not unlimited. Legacy public text is formatted for display without rewriting saved posts.

Local verification: `npm run check`, then with `npm run dev -- --port 5173` running, execute `node tests/brand-first-ui.mjs`, `node tests/new-offer-ui.mjs`, `node tests/deal-community-ui.mjs`, `node tests/community-navigation-ui.mjs`, `node tests/forum-ui.mjs`, and `node tests/review-ui.mjs`. Browser scripts intercept API calls and do not write live data.
