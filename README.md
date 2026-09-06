# Counter

依 `b1.md` 實作的品牌邀約管理平台：Vue 前端、Cloudflare Pages Functions 後端、Supabase Auth／PostgreSQL／Storage、Brevo API 郵件。核心評分為可解釋的規則計算，不使用 AI API。

## 手動同步 GitHub → Cloudflare

**每次更新只部署程式，不初始化、重建或清空 Supabase。** `npm run build` 僅編譯前端與 `_worker.js`，沒有資料庫連線、SQL、seed、reset 或 migration 指令。本專案不建立自動推送、GitHub Actions 或部署時資料庫作業。

1. 本機執行 `npm ci`、`npm run check`。
2. 自行確認變更，再手動 commit／push 到你的 GitHub repository。不要提交 `.env`、`admin.sql`、`z`、`node_modules`、`dist`；`.gitignore` 已排除它們。
3. 在 Cloudflare **Workers & Pages → Pages → Connect to Git** 選取 repository。
4. 建置命令：`npm run build`；輸出目錄：`dist`；根目錄：本專案根目錄；Node.js：22 或 24。
5. Pages 的 Variables and Secrets 分別設定 Production／Preview 所需值。正式資料庫參數不要配置到測試 Preview；可留空讓 Preview 拒絕資料操作。
6. 每次手動同步 GitHub 後，Pages 建置同一份程式。前端與 `/api` 同源，後端由 `dist/_worker.js` 部署，不需另一個 Worker 或 CORS 白名單。

不要將 `all.sql` 或 `admin.sql` 設為 build command、啟動鉤子或自動部署工作。本次沒有推送 GitHub、部署 Cloudflare、修改正式 Supabase 或寄出郵件。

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

更改 `server/` 後重新執行 `npm run build`；Wrangler 會載入新的 `_worker.js`。本機若使用真實 `.env`，操作網站會寫入其指定專案；離線瀏覽器測試則全部攔截成假資料。

## 已有流程

- 帳號或 Email 登入、六位圖片數字、五分鐘有效與一次使用、HttpOnly session、JWT 驗證、停用拒絕。
- 廠商與標籤、分類備註、案件條件與狀態、原文版本、决策草稿、合作結果。
- 五維即時評分、缺漏維度正規化、雷區排除、分幣別報酬、個人基準價與級距、偏好／風險項目、個人及管理員預設權重。
- `pic` 頭像、`photo` 案件圖（四張／每張 2,000,000 bytes）、60 秒 signed URL、上傳前驗證檔案特徵與大小。
- 管理員建立／啟停會員、歡迎信與重寄紀錄、忘記密碼與設定密碼。建帳使用 request ID，重試不重複建立會員。寄信失敗不刪除帳號。

評分細節見 `shared/scoring.js` 與 `b1.md` 第 13 節。報表每次取得新資料時重算；已開啟頁面用「更新資料」取得其他視窗／管理員的變更，未使用即時推播。

## 驗證與限制

- `npm test`：評分、級距、幣別、缺漏、風險、歷史排除、輸入限制、跨來源請求及未設定環境拒絕。
- `npm run build`：前端及 Worker bundle。建置不需要真實環境值，也不連線資料庫。
- `tests/database.sql`：**僅本機假資料庫使用**，檢查 RLS、權限、圖片上限、驗證碼與限流，最後 rollback 測試資料。不可拿到正式 Supabase 執行。
- Vite 啟動後 `node tests/ui-check.mjs`：使用已安裝 Edge，測試所有頁面、登入導頁、編輯廠商、儲存案件與手機寬度。API 全部為測試攔截，沒有真實登入／寄信／Storage 寫入。
- 正式上線前仍需實際驗證 Supabase 的 JWT 簽章設定、Auth 邀請／重設、Brevo 寄件授權與 Storage 操作。本機 SQL 測試不是 Supabase Auth／Storage 服務端到端測試。
- 郵件不自動定時重試。`sending` 且回應不明時，先以 Brevo 後台查詢結果；確認未寄出後由資料庫管理者將該**單筆**工作標為 `failed` 再於後台重寄，避免誤發兩封。重試至多五次。
- 無基準價或跨幣別不提供猜測分數。History 採其他已合作案件的前四維平均，無可比較歷史為中性 50。模型不是市場行情或收入保證。

## 參考

- [Cloudflare Pages advanced mode](https://developers.cloudflare.com/pages/functions/advanced-mode/)
- [Wrangler 本機環境變數](https://developers.cloudflare.com/workers/local-development/environment-variables/)
- [Supabase generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)
