# Counter

依 `b1.md` 實作的品牌邀約管理平台：Vue 前端、Cloudflare Workers 後端（保留 Pages 相容設定）、Supabase Auth／PostgreSQL／Storage、Brevo API 郵件。核心評分為可解釋的規則計算，不使用 AI API。

## 手動同步 GitHub → Cloudflare Workers

**每次更新只部署程式，不初始化、重建或清空 Supabase。** 建置僅編譯前端與後端，沒有資料庫連線、SQL、seed、reset 或 migration 指令。本專案不自動推送 GitHub。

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

- **已有 `all.sql` 建置的資料庫：不要重跑 `all.sql`。** 備份並審查後，僅手動執行 `migrations/001_runtime.sql`。此 migration 增加欄位、函式與權限，保留原有業務資料及評分快照，重跑不會覆寫個人或系統設定。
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
