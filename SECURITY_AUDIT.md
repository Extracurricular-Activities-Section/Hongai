# 臨時海外表單資安稽核報告（SECURITY_AUDIT）

- **專案**：Hongai
- **儲存庫**：https://github.com/Extracurricular-Activities-Section/Hongai.git
- **基準 commit（開始稽核時）**：`9b7f57dc9a2a94f64b430a3e50ab1f7d29c97a8f`
- **工作分支**：`security/temp-overseas-hardening`
- **正式站**：https://hkhi.pages.dev（稽核期間**未**自動部署本分支）
- **範圍**：Temporary Overseas Application Form
- **日期**：2026-12-11

## 驗證狀態總覽（SEC-001～011）

| ID | 主題 | verification_status | 說明摘要 |
|----|------|---------------------|----------|
| SEC-001 | Transport Security | PARTIALLY_CONFIRMED → 已強化 | HTTPS／CSP／XFO 既有；補 HSTS、API `Cache-Control: no-store` |
| SEC-002 | Sensitive Data Encryption | CONFIRMED（庫存明文）→ 已強化 | 傳輸層 hybrid 既有；本分支新增 AES-256-GCM **at-rest** |
| SEC-003 | Submission Integrity | CONFIRMED → **產品接受殘餘風險** | 同學號再送仍會作廢舊有效件（營運要求維持此流程） |
| SEC-004 | Admin API Authorization | PARTIALLY_CONFIRMED → 已強化 | `requireStaff` 已存在；補 no-store、unvoid 互斥 |
| SEC-005 | Turnstile Enforcement | CONFIRMED → 已強化 | 先前依 secret 有無 fail-open；改為**缺 secret 即 500** |
| SEC-006 | Distributed Rate Limiting | PARTIALLY_CONFIRMED → 已強化 | D1 限流已存在；改為解密前先 IP 限流；註明非全球絕對一致 |
| SEC-007 | Request / Attachment | CONFIRMED → 已強化 | 缺 body 上限／magic bytes；已補 |
| SEC-008 | Email Privacy | CONFIRMED → 已強化 | 確認信曾含大量欄位；改為最小通知 |
| SEC-009 | Secrets / Logging | PARTIALLY_CONFIRMED → 已強化 | 弱 pepper 已禁；IP 雜湊改 HMAC-SHA256 |
| SEC-010 | CSV / Admin Export | PARTIALLY_CONFIRMED → 已強化 | `csvCell` 公式防護既有；匯出加 no-store |
| SEC-011 | Free Plan Compatibility | NOT_VERIFIABLE（配額）／文件化 | 僅用 Workers／D1／Web Crypto；無付費綁定 |

## 發現明細

### FIND-001 — D1 `payload_json` 明文（SEC-002）

- **severity**：P0
- **verification_status**：CONFIRMED（稽核當下程式）
- **affected_file**：`workers/hk-api/src/routes/temp-overseas.ts`
- **line_range**：寫入 `JSON.stringify(payload)`（強化前）
- **evidence**：送出路由於解密後直接序列化明文 JSON 寫入 D1
- **security_impact**：資料庫備份／D1 外洩即可讀取身分證等敏感欄位
- **remediation**：AES-256-GCM at-rest（`HK_TEMP_OVERSEAS_DATA_KEY`）；管理端解密後顯示
- **implementation_status**：已於本分支實作；**需手動設定 secret 後方可寫入**
- **test_result**：AES-GCM round-trip／tamper 測試通過
- **residual_risk**：舊明文列相容讀取；`student_no` 欄位仍明文（查詢需要，見 HARDENING）
- **free_plan_compatibility**：相容（Web Crypto + D1）

### FIND-002 — 同學號再送作廢他人申請（SEC-003）

- **severity**：P0
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/routes/temp-overseas.ts`
- **line_range**：`UPDATE … voided_at` + `INSERT`（再送政策）
- **evidence**：公開 POST 以 `student_no` 作廢有效列後插入新列
- **security_impact**：攻擊者通過 Turnstile 後可用被害者學號取代有效申請
- **remediation**：建議改 409 或 Email OTP；**產品決定維持自動作廢＋新增**
- **implementation_status**：**未採用 409**（依營運指示保留原流程）；風險保留為 residual
- **test_result**：N/A（行為維持）
- **residual_risk**：同學號非強所有權證明；依賴 Turnstile／限流降低濫用
- **free_plan_compatibility**：相容

### FIND-003 — Turnstile fail-open（SEC-005）

- **severity**：P0
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/routes/temp-overseas.ts`
- **evidence**：`if (env.HK_TURNSTILE_SECRET_KEY) { … }` 缺 secret 則略過
- **security_impact**：設定遺失時機器人可直送
- **remediation**：缺 secret → 500；有 secret 必驗證後才寫庫／寄信
- **implementation_status**：已實作
- **test_result**：程式路徑審查
- **residual_risk**：Campus 擋 Cloudflare 時合法使用者無法送出
- **free_plan_compatibility**：相容

### FIND-004 — 管理端 unvoid 可能多筆有效件（SEC-004）

- **severity**：P1
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/routes/admin-temp-overseas.ts`
- **evidence**：還原時未檢查同學號其他有效件
- **security_impact**：資料完整性／審核混亂
- **remediation**：存在其他有效件則 409
- **implementation_status**：已實作
- **test_result**：程式路徑審查
- **residual_risk**：無
- **free_plan_compatibility**：相容

### FIND-005 — 確認信過多敏感欄位（SEC-008）

- **severity**：P1
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/lib/temp-overseas-mail.ts`
- **evidence**：強化前 `buildFieldRows` 含身障／金額／行程等
- **security_impact**：未驗證信箱成為個資第二外洩通道
- **remediation**：申請人／職員信僅保留最小識別欄位
- **implementation_status**：已實作
- **test_result**：靜態審查
- **residual_risk**：`RESEND_API_KEY` 未設定時仍不寄信（營運風險）
- **free_plan_compatibility**：相容

### FIND-006 — 附件僅 MIME／大小檢查（SEC-007）

- **severity**：P1
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/lib/temp-overseas.ts`
- **evidence**：強化前無 magic bytes／檔名消毒
- **security_impact**：惡意內容偽裝上傳
- **remediation**：allowlist + magic bytes + 檔名消毒 + body 上限
- **implementation_status**：已實作
- **test_result**：magic-byte 單元測試通過
- **residual_risk**：證明檔仍存於加密 payload 內（體積大）
- **free_plan_compatibility**：相容

### FIND-007 — 敏感回應缺少 no-store（SEC-001／010）

- **severity**：P1
- **verification_status**：PARTIALLY_CONFIRMED
- **affected_file**：`workers/hk-api/src/lib/http.ts`、admin／public routes
- **evidence**：通用 `json()` 未設 Cache-Control
- **remediation**：`jsonNoStore`；CSV 匯出同設
- **implementation_status**：已實作
- **test_result**：靜態審查
- **residual_risk**：瀏覽器記憶體／擴充功能仍可能暫存
- **free_plan_compatibility**：相容

### FIND-008 — IP 雜湊非 HMAC（SEC-009）

- **severity**：P1
- **verification_status**：CONFIRMED
- **affected_file**：`workers/hk-api/src/lib/temp-overseas.ts` `hashIp`
- **evidence**：`SHA-256(pepper|ip)`
- **remediation**：改 `HMAC-SHA256(pepper, ip)`
- **implementation_status**：已實作（新寫入列生效）
- **test_result**：靜態審查
- **residual_risk**：歷史 `client_ip_hash` 不可比對新演算法
- **free_plan_compatibility**：相容

### FIND-009 — npm audit high（依賴）

- **severity**：P1
- **verification_status**：CONFIRMED（掃描結果）
- **affected_file**：`package-lock.json`（vite／ws／zod 等）
- **evidence**：`npm audit --audit-level=high` 回報 10 vulnerabilities（1 moderate, 9 high）
- **security_impact**：多為開發／建置鏈；生產 Pages 靜態資產風險較低但仍應追蹤
- **remediation**：於維護窗口評估 `npm audit fix`（本任務未自動升版以免破壞建置）
- **implementation_status**：已記錄；**未**自動修依賴
- **test_result**：audit 已執行
- **residual_risk**：開發機 `vite`/`ws` 風險仍在
- **free_plan_compatibility**：N/A

### FIND-010 — Worker 公開端點可直連（SEC-011）

- **severity**：P1
- **verification_status**：CONFIRMED
- **affected_file**：部署拓樸 `hongai.*.workers.dev`
- **evidence**：瀏覽器 CSP `connect-src` 指向獨立 Worker；可繞過 Pages 主機名假設
- **security_impact**：保護必須做在 Worker 本身（本專案已如此）
- **remediation**：持續於 Worker 強制加密／Turnstile／授權；文件化
- **implementation_status**：文件化（非缺陷關閉）
- **test_result**：N/A
- **residual_risk**：Free plan 無進階 WAF 綁定於 pages.dev
- **free_plan_compatibility**：限制已揭露

## 偽陽性／未驗證

| 項目 | 狀態 |
|------|------|
| 「完全無加密」 | 偽陽性相對於傳輸層：稽核前已有 RSA+AES 送件加密 |
| TLS 密碼套件細節 | NOT_VERIFIABLE（無企業級 TLS 掃描器於本環境） |
| Turnstile hostname allowlist | NOT_VERIFIABLE（Cloudflare Dashboard 手動設定） |
| Resend 正式寄送 | NOT_VERIFIABLE（secret 可能未設） |

## 工具執行紀錄

| 工具 | 是否執行 | 結果摘要 |
|------|----------|----------|
| `npm run typecheck` | 是 | 通過 |
| `npm run build` | 是 | 通過 |
| `npm run security:secrets` | 是 | `findings: []` |
| `npm audit --audit-level=high` | 是 | 10 件（見 FIND-009） |
| `node --test` security scripts | 是 | 5/5 通過 |
| Semgrep / CodeQL / Gitleaks / ZAP | **否** | 環境未提供／未執行；不得宣稱已跑 |
| OSV-Scanner | **否** | 未執行 |

## 結論

P0 項目於本分支均有對應修復或明確阻擋條件；正式環境需依 `SECURITY_DEPLOYMENT_CHECKLIST.md` 手動設定 `HK_TEMP_OVERSEAS_DATA_KEY` 等 secrets 後再部署。本報告**不宣稱**絕對安全。
