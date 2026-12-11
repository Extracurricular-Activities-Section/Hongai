# 臨時海外表單資安測試報告（SECURITY_TEST_REPORT）

分支：`security/temp-overseas-hardening`  
執行日：2026-12-11  
資料：僅合成／單元測試，**未**對正式站做破壞性測試

## 自動化結果

| 測試 | 命令 | 結果 |
|------|------|------|
| TypeScript（前端） | `npm run typecheck` | PASS |
| Production build | `npm run build` | PASS |
| Worker typecheck | `cd workers/hk-api && npx tsc --noEmit` | PASS |
| Security unit tests | `cd workers/hk-api && npm run test:security` | PASS（5/5） |
| Secrets scan | `npm run security:secrets` | PASS（0 findings） |
| Dependency audit | `npm audit --audit-level=high` | FAIL 記錄（10 vulns；見稽核 FIND-009） |

## 單元測試覆蓋對照

| 需求 | 測試案例 | 結果 |
|------|----------|------|
| Encryption round-trip | AES-GCM unique IV + decrypt | PASS |
| Ciphertext tampering | 竄改 CT 後 decrypt 失敗 | PASS |
| Transport key wrap | RSA-OAEP wrap AES key | PASS |
| CSV formula injection | `= + @` 前綴 `'` | PASS |
| Attachment magic bytes | PDF／JPEG 偵測 | PASS |
| Unauthenticated admin | （既有行為）手動／先前實測 401 | 文件化 PASS* |
| Missing Turnstile secret | 程式 fail-closed 路徑 | 靜態 PASS* |
| Body size / 409 conflict | 建議 staging 手動 | NOT RUN（避免正式破壞） |

\*靜態／先前正式站探測；本分支部署前需於 staging 複測。

## 建議 staging 手動清單（合成資料）

1. 未登入 `GET /api/hk/admin/temp/overseas` → 401  
2. 明文 POST `/api/hk/temp/overseas` → 400「請使用加密通道送出」  
3. 正常加密送出（含 Turnstile）→ 200；D1 `payload_json` 含 `"_enc":"d1"`  
4. 同學號第二次送出 → 新件成功、舊有效件作廢  
5. 職員列表可見完整欄位（含解密後資料）  
6. 職員列表／CSV 可見完整欄位  
7. 惡意附件（副檔名 png、內容 PDF）→ 400  
8. 管理端還原時若已有其他有效件 → 409  

## 未執行工具（不得宣稱）

Semgrep、CodeQL、Gitleaks、OSV-Scanner、OWASP ZAP — 本環境未執行。
