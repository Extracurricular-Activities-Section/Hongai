# 臨時海外研修公開表單 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 提供免登入公開臨時海外研修收件頁、D1 暫存、staff CSV（Excel 可開）匯出，且不碰 PB 帳號／不新增 PB collection。

**Architecture:** 公開頁在 apply surface；送件與列表走 `workers/hk-api`；資料存 Cloudflare D1；官方 6 檔放 `public/temp-overseas/` 靜態下載；匯出沿用既有 UTF-8 BOM CSV（與 `admin-applications-csv` 一致，不新增 xlsx 依賴）。欄位契約見 `docs/superpowers/specs/2026-12-10-temp-overseas-form-design.md`。

**Tech Stack:** React 19 + Vite、Zod、Cloudflare Workers + D1、既有 `toCsv`／`requireStaff`、Turnstile。

**Note:** 除非使用者要求，實作過程**不要 git commit**（repo 使用者規則優先於本計畫內的 commit 步驟）。

---

## File map

| Path | Responsibility |
|------|----------------|
| `workers/hk-api/migrations/0001_temp_overseas.sql` | D1 schema |
| `workers/hk-api/wrangler.jsonc` | D1 binding `TEMP_OVERSEAS_DB` + Turnstile vars |
| `workers/hk-api/src/lib/http.ts` | Extend `WorkerEnv` with D1 + Turnstile |
| `workers/hk-api/src/lib/temp-overseas.ts` | Validate payload、serialize export row、ip hash |
| `workers/hk-api/src/routes/temp-overseas.ts` | Public POST upsert + rate limit + Turnstile |
| `workers/hk-api/src/routes/admin-temp-overseas.ts` | Staff list / void / export.csv |
| `workers/hk-api/src/index.ts` | Wire handlers |
| `public/temp-overseas/*` | 6 官方檔案 |
| `src/lib/validation/temp-overseas.ts` | 前端 Zod schema（對齊契約） |
| `src/features/temp-overseas/api.ts` | Public + staff API clients |
| `src/pages/public/temp-overseas-page.tsx` | 公開填寫頁 |
| `src/pages/admin/temp-overseas-page.tsx` | 承辦列表／匯出 |
| `src/app/router/index.tsx` | Routes |
| `src/components/layout/admin-layout.tsx` | Nav link |
| `src/pages/public/student-login-page.tsx` | 導流入口（可選但建議） |
| `docs/ENVIRONMENT-VARIABLES.md` | D1 / Turnstile 變數 |

---

### Task 1: D1 schema + Worker env binding

**Files:**
- Create: `workers/hk-api/migrations/0001_temp_overseas.sql`
- Modify: `workers/hk-api/wrangler.jsonc`
- Modify: `workers/hk-api/src/lib/http.ts`

- [x] **Step 1: Add D1 migration**

```sql
-- workers/hk-api/migrations/0001_temp_overseas.sql
CREATE TABLE IF NOT EXISTS temp_overseas_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  student_no TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  student_confirmed INTEGER NOT NULL,
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  client_ip_hash TEXT,
  user_agent TEXT,
  voided_at TEXT,
  voided_by_staff_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_temp_overseas_updated_at
  ON temp_overseas_submissions (updated_at);
```

- [ ] **Step 2: Bind D1 in wrangler.jsonc**

Add (name can be created with `wrangler d1 create hongai-temp-overseas` when provisioning):

```jsonc
"d1_databases": [
  {
    "binding": "TEMP_OVERSEAS_DB",
    "database_name": "hongai-temp-overseas",
    "database_id": "local-dev-placeholder",
    "migrations_dir": "migrations"
  }
]
```

Add vars placeholders: `HK_TURNSTILE_SITE_KEY` (public), secret `HK_TURNSTILE_SECRET_KEY` via `.dev.vars`／wrangler secret.

- [ ] **Step 3: Extend WorkerEnv**

```ts
TEMP_OVERSEAS_DB: D1Database
HK_TURNSTILE_SITE_KEY?: string
HK_TURNSTILE_SECRET_KEY?: string
```

- [ ] **Step 4: Verify typecheck**

Run: `npm.cmd run worker:typecheck`  
Expected: PASS（或僅既有無關錯誤；新欄位須被引用處編譯通過）

---

### Task 2: Shared validation + export row helpers (Worker)

**Files:**
- Create: `workers/hk-api/src/lib/temp-overseas.ts`

- [ ] **Step 1: Implement**

- `SCHEMA_VERSION = 'temp_overseas_word_v1'`
- `parseAndValidateTempOverseas(body: unknown): { student_no; payload; student_confirmed }` — 對齊 spec §4；身分證 `^[A-Z][0-9]{9}$`（先 upper）；條件必填 `bank_account_note`／`allowance_detail`／`other_funding_detail`
- `hashIp(ip: string, pepper: string): Promise<string>` — SHA-256 hex
- `exportHeaders(): string[]` — 穩定 code 順序
- `toExportRow(record): string[]` — flatten monthly_plan_1..12、serialize other_requested_items
- `assertRateLimit(...)` — 簡易記憶體 Map（Worker isolate）：同 IP 每分鐘 ≤ 10、同學號每小時 ≤ 5；超限 throw 429

- [ ] **Step 2: Typecheck**

Run: `npm.cmd run worker:typecheck`

---

### Task 3: Public submit route

**Files:**
- Create: `workers/hk-api/src/routes/temp-overseas.ts`
- Modify: `workers/hk-api/src/index.ts`

- [ ] **Step 1: Implement `POST /api/hk/temp/overseas`**

流程：
1. JSON body + optional `turnstile_token`
2. 若設定了 `HK_TURNSTILE_SECRET_KEY`，向 `https://challenges.cloudflare.com/turnstile/v0/siteverify` 驗證；未設定時僅在非 production 略過並 log（本機可開發）
3. validate + rate limit
4. D1：`SELECT id, submitted_at FROM temp_overseas_submissions WHERE student_no = ?`
5. 有則 UPDATE payload／updated_at；無則 INSERT 新 UUID
6. 回傳 `{ ok: true, student_no, submitted_at, updated_at }` — **不含** payload／身分證

- [ ] **Step 2: Wire in `index.ts`** before proxy

- [ ] **Step 3: Typecheck**

---

### Task 4: Admin list / void / export

**Files:**
- Create: `workers/hk-api/src/routes/admin-temp-overseas.ts`
- Modify: `workers/hk-api/src/index.ts`

- [ ] **Step 1: Endpoints**

- `GET /api/hk/admin/temp/overseas` — `requireStaff()`；列表摘要（id, student_no, name, email, submitted_at, updated_at, voided_at）；預設排除 voided 可用 `?include_voided=1`
- `POST /api/hk/admin/temp/overseas/:id/void` — body `{ voided: boolean }`；寫 audit 至既有 events 機制（若方便；否則至少 console 不記 PII）
- `GET /api/hk/admin/temp/overseas/export.csv` — 未作廢列；`toCsv(exportHeaders(), rows)` + BOM；`Content-Disposition: attachment; filename="temp-overseas-….csv"`；audit

- [ ] **Step 2: Wire + typecheck**

---

### Task 5: Static download assets

**Files:**
- Create: `public/temp-overseas/`（複製使用者提供之 6 檔，檔名與 spec 一致）

Source dir: `C:\Users\i0905\Downloads\drive-download-20261210T152706Z-1-001\`

- [ ] **Step 1: Copy files into `public/temp-overseas/`**
- [ ] **Step 2: Confirm Vite serves `/temp-overseas/0.自我檢核表.pdf` etc.**

---

### Task 6: Frontend Zod + API + public page

**Files:**
- Create: `src/lib/validation/temp-overseas.ts`
- Create: `src/features/temp-overseas/api.ts`
- Create: `src/pages/public/temp-overseas-page.tsx`
- Modify: `src/app/router/index.tsx` — add `{ path: '/temp/overseas', element: <TempOverseasPage /> }` under `publicStudentRoutes`
- Modify: `src/pages/public/student-login-page.tsx` — 加「海外研修臨時申請」連結

- [ ] **Step 1: Zod schema 對齊 Worker 規則**
- [ ] **Step 2: `submitTempOverseas(payload)` → `POST /api/hk/temp/overseas`（走既有公開 fetch／hk client，無需 auth）**
- [ ] **Step 3: 公開頁 UI**

分節：說明、下載區（6 個 `<a href="/temp-overseas/..." target="_blank" rel="noopener">`）、表單欄位、確認勾選、送出前提示覆蓋、成功狀態。  
Turnstile：若 `import.meta.env.VITE_TURNSTILE_SITE_KEY` 存在則嵌入 widget，token 一併送出。  
Traditional Chinese；使用既有 `Button`／`Input`／layout tokens，不要另建設計系統。

- [ ] **Step 4: `npm.cmd run typecheck`**

---

### Task 7: Admin UI

**Files:**
- Create: `src/pages/admin/temp-overseas-page.tsx`
- Create: staff API helpers in `src/features/temp-overseas/api.ts`
- Modify: `src/app/router/index.tsx` — `temp-overseas` under adminRoutes
- Modify: `src/components/layout/admin-layout.tsx` — nav「臨時海外收件」

- [ ] **Step 1: 列表＋匯出按鈕＋作廢**
- [ ] **Step 2: typecheck + lint**

---

### Task 8: Docs + local verification

**Files:**
- Modify: `docs/ENVIRONMENT-VARIABLES.md`

- [ ] **Step 1: Document** `TEMP_OVERSEAS_DB`、`HK_TURNSTILE_*`、`VITE_TURNSTILE_SITE_KEY`、`wrangler d1 migrations apply`
- [ ] **Step 2: Local checks**

```text
npm.cmd run worker:typecheck
npm.cmd run typecheck
npm.cmd run lint
```

Manual: `npm.cmd run worker:dev` + `npm.cmd run dev` → 開啟 `/temp/overseas` 送一筆 → 管理站列表可見 → 匯出 CSV 表頭為 code。

- [ ] **Step 3: Mark plan tasks done in this file as completed when finished**

---

## Deviation from spec (approved for YAGNI)

- 匯出檔為 **CSV（UTF-8 BOM，Excel 可開）**，非 `.xlsx` binary，以重用 `workers/hk-api/src/lib/csv.ts`、零新依賴。UI 文案可寫「匯出 Excel（CSV）」。
