# 臨時海外表單資安部署檢查清單（SECURITY_DEPLOYMENT_CHECKLIST）

> **本手冊禁止自動部署。** 需負責人明確下令後才可部署至正式環境。  
> 分支：`security/temp-overseas-hardening`（勿直接 push 到 `master`／`main` 除非經 PR）

## 0. 部署前 blockers

- [ ] 已審核 `SECURITY_AUDIT.md`／`SECURITY_HARDENING.md`  
- [ ] 營運同意 **同學號再送改為 409**（不再自動作廢）  
- [ ] 已準備 `HK_TEMP_OVERSEAS_DATA_KEY`（見下）  
- [ ] 確認 `HK_TURNSTILE_SECRET_KEY`、`HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK`、`HK_IDENTITY_PEPPER` 仍存在於 Worker `hongai`  
- [ ] PR 審查通過；CI（typecheck／lint／build／secrets scan）綠燈  

## 1. 產生庫存加密金鑰（本機一次性，勿提交 Git）

```bash
# PowerShell 範例：32 bytes → base64
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])
```

或 Node：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

寫入 Worker secret（**勿把值貼到聊天／commit**）：

```bash
cd workers/hk-api
# 將金鑰透過 stdin 餵入，勿寫進 shell history 檔案
npx wrangler secret put HK_TEMP_OVERSEAS_DATA_KEY --name hongai
```

## 2. 建議部署順序

1. `wrangler d1 migrations apply hongai-temp-overseas --remote`（若尚有未套用 migration）  
2. `cd workers/hk-api && npx wrangler deploy`（僅在明確授權後）  
3. 前端：`npm run build` → `npx wrangler pages deploy dist --project-name=hkhi`（僅在明確授權後）  
4. 煙測 staging／正式：config 有 `crypto`；明文 POST 400；管理端登入可看完整資料  

## 3. Cloudflare Dashboard 手動項

- [ ] Turnstile widget hostnames 含 `hkhi.pages.dev`（及預覽網域若需要）  
- [ ] 確認 Free plan：未誤開付費 WAF／Rate Limit binding  
- [ ] （建議）輪替曾在對話中出現過的 Turnstile Secret  

## 4. 回滾（Rollback）

| 層級 | 作法 |
|------|------|
| Worker | 於 Cloudflare Dashboard 回滾至上一 Version ID |
| Pages | 部署前一成功 deployment |
| 資料 | **不要**刪 D1；新密文列需對應 DATA_KEY；遺失 DATA_KEY 將無法解密新列 |
| 行為回滾 409 | 需還原舊版 Worker 程式（自動作廢邏輯）— 僅在風險接受下執行 |

## 5. 舊明文列

- 讀取相容，無需遷移即可顯示  
- 可選維護：職員匯出後、或撰寫一次性重加密腳本（**需另開變更單**，本清單不含自動改寫正式資料）

## 6. 潛在費用

- **$0 額外經常性費用**（維持 Cloudflare Free + 既有 Resend 用量）  
- Resend／流量超量依既有帳務；本強化未新增付費 Cloudflare 產品  

## 7. 部署後驗證（合成資料）

- [ ] `GET /api/hk/temp/overseas/config` → `crypto` 存在、`open` 正確  
- [ ] 明文 POST → 400  
- [ ] 完整加密送出 → 成功；後台可見完整欄位  
- [ ] 同學生號再送 → 409  
- [ ] 未登入 admin API → 401  
- [ ] CSV 下載 `Cache-Control: no-store`  
