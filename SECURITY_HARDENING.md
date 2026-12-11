# 臨時海外表單資安強化說明（SECURITY_HARDENING）

分支：`security/temp-overseas-hardening`  
基準 commit：`9b7f57dc9a2a94f64b430a3e50ab1f7d29c97a8f`

## 架構決策（defense-in-depth）

1. **傳輸**：瀏覽器 RSA-OAEP-256 包裝 AES-256-GCM（既有）→ Worker 解密  
2. **庫存**：Worker 以 AES-256-GCM 再加密後寫入 D1 `payload_json`（新增）  
3. **後台**：職員 JWT（`requireStaff`）→ 解密後回傳完整欄位（管理／CSV 可見完整資訊）  
4. **識別查詢**：`student_no` 欄位維持明文以便索引／去重（最小化暴露並文件化）

## 工作流程變更（需營運知情）

| 項目 | 舊行為 | 新行為 |
|------|--------|--------|
| 同學號再送 | 自動作廢舊有效件並新增 | **維持產品行為**：新送出＋舊有效件自動作廢（殘餘風險已記錄） |
| Turnstile | secret 缺失則略過 | secret 缺失 → **500**（fail closed） |
| 確認信 | 幾乎全欄位 | 最小通知（無身分證／身障／附件） |

## 主要程式變更

- `workers/hk-api/src/lib/temp-overseas-at-rest.ts` — at-rest 加解密  
- `workers/hk-api/src/routes/temp-overseas.ts` — 限流順序、Turnstile 強制、at-rest 寫入、再送作廢舊件  
- `workers/hk-api/src/routes/admin-temp-overseas.ts` — 解密讀取、unvoid 互斥、no-store  
- `workers/hk-api/src/lib/temp-overseas.ts` — 附件 magic bytes、body 上限、HMAC IP  
- `workers/hk-api/src/lib/temp-overseas-mail.ts` — 郵件最小化  
- `workers/hk-api/src/lib/http.ts` — `jsonNoStore`  
- `public/_headers` — HSTS  
- `workers/hk-api/scripts/temp-overseas-security.test.mjs` — 回歸測試  

## 金鑰與版本

| Secret / Var | 用途 |
|--------------|------|
| `HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK` | 傳輸解密（RSA 私鑰 JWK JSON） |
| `HK_TEMP_OVERSEAS_DATA_KEY` | 庫存 AES-256 key（**base64 編碼 32 bytes**），kid=`k1` |
| `HK_TURNSTILE_SECRET_KEY` | Turnstile（必填） |
| `HK_IDENTITY_PEPPER` | IP HMAC pepper（禁弱預設） |
| `HK_TEMP_OVERSEAS_CLOSES_AT` | 截止時間（既有 var） |

### 舊資料相容

- 讀取：無 `_enc:"d1"` 標記的 `payload_json` 視為**舊明文**，管理端仍可顯示  
- 寫入：新送出一律 at-rest 密文  
- **非破壞性**：未自動改寫既有列；可選背景重加密列於未來維護窗口執行（需另開變更）

## Free plan 相容性

- 僅使用 Workers + D1 + Web Crypto + Turnstile + Pages headers  
- **未**引入 Queues／付費 Rate Limiting binding／付費 WAF  
- D1 限流為**單資料庫強一致**，跨區域邊緣節點仍可能有短窗競態；屬 Free 可接受限制  

## 剩餘風險（摘要）

- 瀏覽器填表當下記憶體明文  
- 公鑰／Worker URL 可見於前端  
- 分散式慢速灌水（不同學號）  
- npm audit 高嚴重度依賴待維護窗口處理  
- Turnstile／Campus 網路可用性  

詳見 `SECURITY_AUDIT.md`。
