# 臨時海外表單部署檢查清單（SECURITY_DEPLOYMENT_CHECKLIST）V3.0

> 本文件僅供人工核准後操作。代理**不會**自動部署或對正式 D1 執行 migration。

## 部署前

- [ ] 合併／部署 commit 與審查分支一致
- [ ] Secrets 已設定且格式正確（勿印出值）：
  - [ ] `HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK`（RSA JWK，模數 ≥2048）
  - [ ] `HK_TEMP_OVERSEAS_DATA_KEY`（base64 解碼＝32 bytes）
  - [ ] `HK_TURNSTILE_SECRET_KEY`
  - [ ] `HK_IDENTITY_PEPPER`（非 `temp-overseas-dev`）
  - [ ] 可選 `HK_TEMP_OVERSEAS_DATA_KEYRING`、`HK_TURNSTILE_EXPECTED_HOSTNAMES`
  - [ ] PocketBase service／Resend（若啟用郵件）
- [ ] Turnstile Dashboard：hostname 含 `hkhi.pages.dev`；action 與 `temp-overseas-submit` 一致
- [ ] `HK_EXTRA_ORIGINS` 正式環境**不含** localhost
- [ ] `HK_TEMP_OVERSEAS_CLOSES_AT`／`OPENS_AT` 為合法 ISO（含時區）

## D1 migration（需明確核准）

1. [ ] 備份 D1 `hongai-temp-overseas`
2. [ ] 偵測重複有效列並作廢較舊者（見 encrypt-legacy 腳本 SQL 範本）
3. [ ] 套用 `migrations/0004_temp_overseas_active_unique.sql`
4. [ ] （可選）歷史明文重加密：`node scripts/temp-overseas-encrypt-legacy.mjs --dry-run` 後依核准執行 UPDATE
5. [ ] 抽樣授權帳號解密驗證（勿記錄明文）

## 部署順序建議

1. [ ] 部署 Worker `hongai`（含新 API 行為）
2. [ ] 部署 Pages `hkhi`
3. [ ] 確認 `/api/hk/temp/overseas/config` 回傳 `open`／`crypto`
4. [ ] 合成資料送出一次成功
5. [ ] 同合成學號再送 → **409**
6. [ ] 職員作廢後再送成功
7. [ ] 未登入管理 API → 401；無模組權限（若已設定 flags）→ 403
8. [ ] CSV 匯出 `Cache-Control: no-store`

## 完成定義

- 全部核取後可標 **READY_FOR_DEPLOYMENT** 之後的「已部署驗證」  
- 僅在正式驗證完成後，人工可標 **SECURITY_ACCEPTED**（本代理不會自行標示）
