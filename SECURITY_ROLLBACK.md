# 臨時海外表單回滾程序（SECURITY_ROLLBACK）V3.0

## 原則

- 優先回滾 **Pages／Worker 程式版本**；勿在未備份情況下刪除 D1 資料  
- 已套用的 `0004` 唯一索引：回滾程式後通常可保留（較安全）  
- 已重加密的 `payload_json`：**不要**嘗試還原成明文

## Worker／Pages

1. 於 Cloudflare Dashboard 將 Worker `hongai` 回滾至上一穩定部署  
2. 將 Pages `hkhi` 回滾至上一穩定部署  
3. 確認 `/api/hk/temp/overseas/config` 與表單可開

## 行為差異（V3 → 舊版）

| 項目 | V3 | 回滾後舊版 |
|------|----|------------|
| 同學號再送 | 409 | 可能恢復「作廢舊件＋新增」 |
| Turnstile 外層 token | 必要／優先 | 可能僅支援密文內 token |
| 列表分頁 | 有 | 舊前端可能忽略 `page` |

若必須暫時恢復自動再送，屬**資安降級**，需書面核准並更新殘餘風險。

## D1

- **勿** DROP `idx_temp_overseas_one_active` 除非確定要恢復多筆有效件  
- 限流表 `temp_overseas_rate_limits` 可清空（不影響申請資料）  
- 金鑰遺失：密文無法復原 — 依金鑰備份／KEYRING 復原，**禁止**現場隨機產生新正式金鑰覆寫

## 聯絡

部署／回滾爭議請找系統承辦與課指組確認營運影響（分機 1506）。
