# Environment Variables

前端公開變數（`VITE_*`）與伺服器密鑰分離。  
**禁止**把任何 secret 做成 `VITE_*`（會打進瀏覽器 bundle）。

> Production secrets：**NOT CONFIGURED**（除非維運已於主機設定；本 repo 不含真實密鑰）。

## Frontend（Vite / Cloudflare Pages）

| Variable | Required | Secret? | Purpose |
| --- | --- | --- | --- |
| `VITE_POCKETBASE_URL` | Yes | No | PocketBase 公開 API base URL |
| `VITE_SUPPORT_EMAIL` | Optional | No | 前端顯示聯絡信箱 |
| `VITE_SUPPORT_PHONE` | Optional | No | 前端顯示聯絡電話 |
| `VITE_MAINTENANCE_MODE` | Optional | No | 維護橫幅（**不**替代後端授權） |
| `VITE_APP_BASE_URL` | Optional | No | 前端公開 URL（若使用） |
| `VITE_TURNSTILE_SITE_KEY` | Optional | No | 臨時海外表單 Turnstile site key（需搭配 Worker secret） |

## Cloudflare Worker（`workers/hk-api`）

| Variable / binding | Required | Secret? | Purpose |
| --- | --- | --- | --- |
| `TEMP_OVERSEAS_DB` | Yes（臨時海外） | No（binding） | D1：`hongai-temp-overseas`；本地 `wrangler d1 migrations apply hongai-temp-overseas --local` |
| `HK_TURNSTILE_SITE_KEY` | Optional | No | Turnstile site key（也可只放前端 `VITE_`） |
| `HK_TURNSTILE_SECRET_KEY` | Optional（有開驗證時 Yes） | **Yes** | Turnstile siteverify；未設定時公開送件不驗證（僅便於本機） |
| `HK_IDENTITY_PEPPER` | Recommended | **Yes** | 亦用於臨時表單 `client_ip_hash` |

正式環境請先 `wrangler d1 create hongai-temp-overseas`，把 `database_id` 寫入 `workers/hk-api/wrangler.jsonc`，再 `wrangler d1 migrations apply hongai-temp-overseas`。

## Server（PocketBase host / PDF sidecar）

| Variable | Required for prod | Secret? | Purpose |
| --- | --- | --- | --- |
| `HK_PDF_SERVICE_URL` | Yes（若啟用 PDF） | No（URL） | PDF sidecar endpoint |
| `HK_PDF_SERVICE_SECRET` | Yes（若啟用 PDF） | **Yes** | Hooks ↔ PDF 服務 mutual secret |
| `HK_VERIFY_BASE_URL` | Recommended | No | 公開驗證頁 base（QR） |
| `PDF_FONT_PATH` | Recommended | No | 授權中文字型路徑 |
| `HK_MAX_UPLOAD_SIZE_MB` | Recommended | No | 附件大小上限 |
| `HK_APP_BASE_URL` | Recommended | No | Email／通知 action link base |
| `HK_MAIL_PROVIDER` | Yes | No | `disabled`／`development`／`resend`／正式 provider 名稱 |
| `HK_MAIL_FROM_EMAIL` | If mailing | No | From address（Resend 需已驗證網域） |
| `HK_MAIL_FROM_NAME` | Optional | No | From display name |
| `RESEND_API_KEY` | If `resend` | **Yes** | Resend API key；僅 wrangler secret／`.dev.vars` |
| `HK_TEMP_OVERSEAS_NOTIFY_EMAIL` | Optional | No | 海外研修送出承辦通知（預設 `hizm@hk.edu.tw`，可逗號分隔） |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` | If SMTP bridge | Mixed | 僅外部 worker 橋接時 |
| `SMTP_PASS`（或 provider API key） | If mailing | **Yes** | **永不** `VITE_` |
| `HK_SUPPORT_EMAIL` / `HK_SUPPORT_PHONE` | Optional | No | 信件內容聯絡資訊 |
| `HK_SCHEDULER_SECRET` | Yes（若啟用 cron） | **Yes** | `X-HAD-Scheduler-Secret` |
| `HK_PREFLIGHT_PB_URL` | Optional | No | `npm run preflight` 探測用 |

## Rules

1. Cloudflare Pages / `wrangler.jsonc` 只放公開 vars 或 dashboard 的非 secret 設定。
2. Mail／PDF／Scheduler／PocketBase Superuser 憑證只存在 PocketBase 主機（或 secret manager）。
3. Delivery／audit metadata **不得**寫入 password、API key、完整身分證。
4. 範例見 repo 根目錄 `.env.example`；正式值用 `docs/PRODUCTION-ENV.md` 占位符填寫流程，**不要 commit 真實值**。

## Status labels

| Area | Typical status until manually configured |
| --- | --- |
| Frontend `VITE_*` | 可於 Pages 設定；仍須對應真實 PB URL |
| Mail provider | **NOT CONFIGURED** 或 `disabled`／`development` |
| Scheduler secret + cron | **NOT CONFIGURED** |
| PDF sidecar | **NOT CONFIGURED**（本機可 development） |
| At-rest identity encryption key | **NOT CONFIGURED**（見 `IDENTITY-AT-REST.md`） |
