# 臨時海外管理端完整填答寬表

Date: 2026-12-11  
Status: approved — implement directly per user

## Goal

管理端 `/admin/temp-overseas` 以 SurveyCake 風格寬表直接列出每筆送件的完整文字填答（橫向捲動），不需另開詳情頁。

## Scope

- 僅臨時海外收件
- 不做：其他類別後台、證明檔預覽／下載、進階搜尋

## API

`GET /api/hk/admin/temp/overseas`（既有 staff 驗證）回傳：

- `columns`: `{ code, label }[]` — 與 CSV 欄位集合對齊（中文 label）；不含 `special_proof` base64
- `items`: 每筆為扁平 `Record`（稽核欄＋序列化後文字／數字）＋ `voided_at`

證明檔僅 `special_proof_name`／`special_proof_mime`。

## UI

- 寬表：中文表頭、儲存格完整顯示可換行
- 左側 sticky：操作、學號、姓名、狀態
- 頂部：含已作廢、重新整理、匯出 CSV 不變

## CSV

匯出第一列改為與寬表相同的中文標籤；布林顯示「是／否」，與網頁一致。

## Acceptance

1. staff 可見完整文字欄位（含身分證字號）
2. 寬表與 CSV 的欄位名稱／顯示格式一致（證明檔無 base64）
3. 非 staff 401／403；作廢／匯出行為不變
