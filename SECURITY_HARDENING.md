# 臨時海外表單最終資安強化說明（SECURITY_HARDENING）V3.0

分支：`security/temp-overseas-final-v3`  
基準 commit：`ee84ddebdd3bd272452a03807eafba7c73f7f4bc`

## 架構決策（defense-in-depth）

1. **傳輸**：瀏覽器 RSA-OAEP-256 + AES-256-GCM；Turnstile token 置於外層信封  
2. **庫存**：AES-256-GCM v2，AAD 綁定 `temp_overseas|v2|{recordId}`  
3. **所有權**：公開端**不可**作廢他人申請；同學號已有有效件 → HTTP 409  
4. **後台**：`requireStaff`（authRefresh／active／revocation）＋可選 `permissions_json.temp_overseas`  
5. **限流**：ingress IP（HMAC 桶）→ 驗證／解密後 app IP／學號桶；不做雙重 ingress 計數  

## 工作流程變更（營運必知）

| 項目 | 舊行為 | 新行為 |
|------|--------|--------|
| 同學號再送 | 自動作廢舊有效件並新增 | **Google 表單模式**：每次 INSERT 新列、保留歷史；不自動作廢 |
| Turnstile | token 在密文內；僅 success | 外層 token；action／hostname／timeout |
| 列表 | 一次載入全部並解密 | 分頁（預設 50，上限 100） |
| CORS／CSP | 正式設定含 localhost | 正式移除；本機用 `.dev.vars` |

## 主要程式變更

- `routes/temp-overseas.ts` — 處理順序、409、外層 Turnstile  
- `routes/admin-temp-overseas.ts` — 模組授權、分頁、匯出上限、strict boolean  
- `lib/temp-overseas.ts` — 串流 body、HMAC 限流、Turnstile 強化、gate fail-closed  
- `lib/temp-overseas-at-rest.ts` — v2 AAD、KEYRING  
- `lib/temp-overseas-crypto.ts` — 信封邊界／IV／金鑰長度驗證  
- `migrations/0004_temp_overseas_active_unique.sql` — 唯一有效學號  
- 前端 submit／Turnstile action／設定 fail-closed／管理分頁  

## 金鑰與版本

| Secret / Var | 用途 |
|--------------|------|
| `HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK` | 傳輸 RSA 私鑰 |
| `HK_TEMP_OVERSEAS_DATA_KEY` | 庫存 AES-256（base64 32 bytes），kid=`k1` |
| `HK_TEMP_OVERSEAS_DATA_KEYRING` | 可選 JSON kid→key（歷史解密） |
| `HK_TURNSTILE_SECRET_KEY` | Turnstile（缺則 500） |
| `HK_TURNSTILE_EXPECTED_HOSTNAMES` | 可選；預設取自 APP URL hostname |
| `HK_IDENTITY_PEPPER` | HMAC pepper（禁弱預設） |

## Free plan

- 維持 Workers + D1 + Web Crypto + Turnstile + Pages  
- **未**綁定付費 WAF／Queues  
- Native Workers Rate Limiting：官方文件未明確標示 Free 可用性 → **維持 D1 限流**為主要控制；區域近似限制已文件化  

## 剩餘風險

- 瀏覽器填表記憶體明文  
- workers.dev 直連（保護在 Worker 本身）  
- 歷史明文列需核准 migration  
- 管理端解密仍耗 CPU（已分頁／匯出硬上限）  
- Magic bytes ≠ 惡意文件掃描  
- 稽核寫入 PocketBase 與 D1 非同一交易  

詳見 `SECURITY_AUDIT.md`、`SECURITY_DEPLOYMENT_CHECKLIST.md`、`SECURITY_ROLLBACK.md`。
