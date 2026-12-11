# 臨時海外表單最終資安稽核報告（SECURITY_AUDIT）V3.0

- **專案**：Hongai
- **儲存庫**：https://github.com/Extracurricular-Activities-Section/Hongai.git
- **基準 commit（開始本輪）**：`ee84ddebdd3bd272452a03807eafba7c73f7f4bc`
- **工作分支**：`security/temp-overseas-final-v3`
- **正式站**：https://hkhi.pages.dev（本輪**未**自動部署／未對正式 D1 執行 migration）
- **範圍**：Temporary Overseas Application
- **基準**：OWASP ASVS / Top 10 / API Security Top 10
- **日期**：2026-12-11

## 驗證狀態總覽（FINAL-001～026）

| ID | 主題 | verification_status | implementation_status |
|----|------|---------------------|------------------------|
| FINAL-001 | Submission ownership | CONFIRMED（舊行為可作廢他人） | FIXED（409＋唯一有效索引） |
| FINAL-002 | Historical encryption | PARTIALLY_CONFIRMED | MITIGATED＋BLOCKED（需核准正式 migration） |
| FINAL-003 | Admin authorization | PARTIALLY_CONFIRMED | FIXED（模組權限＋authRefresh／revocation） |
| FINAL-004 | Production secrets | PARTIALLY_CONFIRMED | ALREADY_SECURE／文件化 fail-closed |
| FINAL-005 | Transport／headers | PARTIALLY_CONFIRMED | FIXED（HSTS／no-store／CSP 去 localhost） |
| FINAL-006 | Backend isolation | PARTIALLY_CONFIRMED | ALREADY_SECURE＋proxy 體積上限 |
| FINAL-007 | Turnstile | CONFIRMED（可再強化） | FIXED（action／hostname／timeout／格式） |
| FINAL-008 | Processing order | CONFIRMED | FIXED（外層 token＋順序重整） |
| FINAL-009 | Rate limiting | PARTIALLY_CONFIRMED | FIXED（分離 ingress／app；去重複計數） |
| FINAL-010 | Rate-limit privacy | CONFIRMED | FIXED（HMAC 桶鍵＋清理） |
| FINAL-011 | Streaming body limits | CONFIRMED | FIXED |
| FINAL-012 | Attachment storage | PARTIALLY_CONFIRMED | MITIGATED（估算＋既有上限對齊） |
| FINAL-013 | Attachment security | PARTIALLY_CONFIRMED | ALREADY_SECURE（magic／MIME／檔名） |
| FINAL-014 | Admin resource limits | CONFIRMED | FIXED（分頁／匯出上限） |
| FINAL-015 | Auth abuse | PARTIALLY_CONFIRMED | ALREADY_SECURE／文件化殘餘 |
| FINAL-016 | Dependencies | CONFIRMED（前輪已清） | ALREADY_SECURE（audit high＝0） |
| FINAL-017 | CSP／CORS | CONFIRMED | FIXED（正式 vars 去 localhost） |
| FINAL-018 | Input／output validation | PARTIALLY_CONFIRMED | FIXED（strict boolean／gate fail-closed） |
| FINAL-019 | Crypto AAD binding | CONFIRMED（缺 AAD） | FIXED（v2 AAD） |
| FINAL-020 | Key versioning | PARTIALLY_CONFIRMED | FIXED（kid＋KEYRING） |
| FINAL-021 | DB atomicity | CONFIRMED | FIXED（唯一有效索引＋競態處理） |
| FINAL-022 | Deadline | PARTIALLY_CONFIRMED | FIXED（無效設定 fail-closed） |
| FINAL-023 | Audit logging | PARTIALLY_CONFIRMED | MITIGATED（可觀測；跨庫非交易） |
| FINAL-024 | Data lifecycle | NOT_VERIFIABLE（需校方政策） | DEFERRED_WITH_JUSTIFICATION |
| FINAL-025 | Email privacy | PARTIALLY_CONFIRMED | ALREADY_SECURE（最小通知） |
| FINAL-026 | Envelope validation | CONFIRMED | FIXED |

## 關鍵發現

### FINAL-001 — 公開再送可作廢他人有效申請

- **priority**：P0
- **verification_status**：CONFIRMED
- **affected_files**：`workers/hk-api/src/routes/temp-overseas.ts`；`migrations/0004_temp_overseas_active_unique.sql`
- **baseline_commit**：`ee84dde…`
- **evidence**：基準碼以 `student_no` UPDATE voided_at 後 INSERT
- **security_impact**：攻擊者通過 Turnstile 後可取代被害者有效申請
- **root_cause**：將學號視為所有權證明
- **remediation**：存在有效列則 409；職員作廢後才可新送；DB 唯一有效索引
- **implementation_status**：FIXED
- **test_commands**：`node --test workers/hk-api/scripts/temp-overseas-security.test.mjs`
- **test_results**：PASS（單元）；正式併發需部署後驗證
- **residual_risk**：職員誤作廢後合法同學可再送
- **free_plan_compatibility**：相容
- **production_action_required**：套用 migration 0004 前先處理重複有效列

### FINAL-002 — 歷史明文 payload

- **priority**：P0
- **verification_status**：PARTIALLY_CONFIRMED（程式仍相容讀取明文；正式庫內容未檢視以免暴露個資）
- **remediation**：`scripts/temp-overseas-encrypt-legacy.mjs`＋檢查清單
- **implementation_status**：MITIGATED；正式加密 migration＝**BLOCKED**（需核准）
- **production_action_required**：備份 → 偵測明文列 → 核准後重加密 → 驗證解密

## 工具執行紀錄

| 工具 | 版本／指令 | 範圍 | Exit | 結果 |
|------|------------|------|------|------|
| TypeScript | `npm run typecheck` / `worker:typecheck` | 前端＋Worker | 0 | PASS |
| Build | `npm run build` | Pages | 0 | PASS |
| Security tests | `node --test workers/hk-api/scripts/temp-overseas-security.test.mjs` | 加密／CSV／附件 | 0 | 10/10 PASS |
| Secret scan | `npm run security:secrets` | tracked | 0 | findings: [] |
| npm audit | `npm audit --audit-level=high` | root lockfile | 0 | 0 vulnerabilities |
| Semgrep / CodeQL / Gitleaks / ZAP / testssl / k6 / OSV-Scanner | — | — | — | **NOT_RUN**（環境未安裝／不可用） |

## 結論

本輪已關閉先前接受的「同學號自動作廢」殘餘風險，並完成 P0／適用 P1 與關鍵 P2。正式就緒需完成 secrets 確認、D1 migration 0004、可選歷史明文重加密，以及 Pages＋Worker 部署對齊。本報告**不宣稱**絕對安全，亦**不**將狀態標為 SECURITY_ACCEPTED。
