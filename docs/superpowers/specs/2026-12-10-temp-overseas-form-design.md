# 臨時海外研修公開表單設計

> Status: APPROVED（使用者已分段確認）  
> Date: 2026-12-10  
> Source template: `弘愛築夢海外研修.docx`（使用者提供之既有紙本／舊表單範本）

## 1. 目標與約束

### 目標

在正式申請系統尚未全面對外開放前，先提供一條**公開、免登入**的臨時海外研修收件通道；承辦可匯出 Excel，之後正式站依同一欄位契約正確匯入。

### 硬性約束

| 約束 | 說明 |
|------|------|
| 不新增 PocketBase collection | 暫存不走 `hk_*` 新集合 |
| 不碰帳號 | 不建立／不修改 `hk_students`，不發 session、不改密碼 |
| 不寫正式申請案 | 不寫入 `hk_applications`／period profile（匯入階段才寫） |
| 欄位以 Word 範本為準 | 不以系統現行 `overseas_study` seed 文案為唯一來源；匯出代碼需可對應正式 schema |
| 官方附件只下載 | 6 份表件僅供下載，臨時表單不強制上傳 |
| 公開可填 | 任何人持連結可送；需基本防濫用 |
| 同學號覆蓋 | 以 `student_no` 為唯一鍵，再送更新同一筆 |

### 本階段範圍（In）

- 公開填寫頁＋送件 API
- D1 暫存＋staff 列表／Excel 匯出
- 6 份官方文件受控下載
- 匯出欄位契約（供後續匯入）

### 本階段不做（Out）

- 正式站 Excel 匯入工具／UI（契約先定死；實作列下一階段）
- 學生／系輔導老師紙本簽核上傳
- 啟用「至少兩項申請」後端強制
- 改動既有學生登入申請主流程語意（僅可加入口導流）

---

## 2. 架構總覽

```text
Browser (apply surface)
  └─ GET  /temp/overseas          公開填寫頁（含下載區）
  └─ GET  /temp/overseas/files/*  官方表件下載
  └─ POST /api/hk/temp/overseas   公開送件（upsert by student_no）

Browser (manage surface)
  └─ /admin/temp-overseas         staff 列表＋匯出
  └─ GET  /api/hk/admin/temp/overseas
  └─ GET  /api/hk/admin/temp/overseas/export.xlsx

Cloudflare Worker (hk-api)
  └─ D1: temp_overseas_submissions
  └─ 靜態／資產：官方 PDF／DOCX（repo 受控路徑或 Worker 資產）
  └─ 不呼叫 PocketBase 建立學生／申請
```

**選定儲存：Cloudflare D1**（目前 Worker 以 PocketBase 為主資料層；本臨時通道刻意不新增 PB collection，故引入 D1 僅服務此暫存用例）。

---

## 3. 資料模型（D1）

### 表 `temp_overseas_submissions`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | TEXT PK | 穩定 UUID |
| `student_no` | TEXT UNIQUE NOT NULL | 覆蓋鍵 |
| `payload_json` | TEXT NOT NULL | 完整送件 JSON（見 §4） |
| `schema_version` | TEXT NOT NULL | 固定 `temp_overseas_word_v1` |
| `student_confirmed` | INTEGER NOT NULL | 1＝已勾選確認條款 |
| `submitted_at` | TEXT NOT NULL | 首次送件 ISO 時間 |
| `updated_at` | TEXT NOT NULL | 最近覆蓋時間 |
| `client_ip_hash` | TEXT | 客戶端 IP 單向雜湊（不存明文） |
| `user_agent` | TEXT | User-Agent 截斷存放 |
| `voided_at` | TEXT NULL | staff 作廢後不進預設匯出 |
| `voided_by_staff_id` | TEXT NULL | 作廢操作者 |

索引：`UNIQUE(student_no)`；`updated_at` 供列表排序。

### `payload_json` 原則

- 扁平＋巢狀並存可接受，但**匯出契約欄位代碼**必須穩定。
- 敏感欄位（身分證字號）僅存 D1 與 staff 匯出；公開 API 回應不得回傳完整 payload。
- 不存附件 binary（本階段無上傳）。

---

## 4. 欄位契約（對齊 Word 範本）

`schema_version = temp_overseas_word_v1`

### 4.1 申請資格

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `application_identity_types` | 申請身分 | string[]（單選，長度固定 1） | 是 |
| `disability_level` | 身心障礙(級距) | string | 勾選身心障礙相關身分時必填 |
| `weak_aid_level` | 獲教育部弱勢助學金補助級別 | string | 勾選經濟與文化不利助學金身分時必填 |
| `special_approving_unit` | 通過單位名稱 | string | 勾選「其他因特殊情況需協助」時必填 |
| `special_proof` | 單位通過證明（name/mime/data） | object | 勾選「其他因特殊情況需協助」時必填（≤1.5MB） |
| `has_applied_before` | 曾經申請弘愛築夢助學金嗎 | boolean | 是 |
| `other_applied_categories` | 必須至少提出兩項以上之申請（本次另勾選類別） | string[] | 否（臨時期僅文案提醒，後端不強制第二類） |

### 4.2 基本資料

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `name` | 姓名 | string | 是 |
| `student_no` | 學號 | string | 是 |
| `identity_number` | 身分證字號 | string | 是（格式：A–Z + 9 位數字，自動大寫） |
| `gender` | 性別 | string | 是 |
| `division` | 部別 | string | 是 |
| `program_type` | 制別 | string | 是 |
| `grade` | 年級 | string | 是 |
| `department_name` | 科系 | string | 是 |
| `phone` | 連絡電話 | string | 是 |
| `line_id` | LINE ID | string | 是 |
| `email` | EMAIL | string | 是 |
| `bank_account_registered` | 已於本校學生系統建置銀行或郵局帳號 | boolean | 是 |
| `bank_account_note` | 無法提供銀行、郵局帳號原因 | string | `bank_account_registered=false` 時必填 |

### 4.3 海外研修規劃

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `overseas_goal` | 目標(出國目的) | string（多選以 `\|` 串接） | 是 |
| `overseas_goals` | 目標(出國目的) 勾選陣列 | string[] | 前端／驗證用；後端亦接受 |
| `international_activity_detail` | 其他國際交流活動詳述 | string | 勾選「其他國際交流活動」時必填 |
| `departure_date` | 預計出國時間 | date | 是 |
| `return_date` | 預計回國時間 | date | 是 |
| `total_days` | 共計天數 | number | 是（可由日期計算，允許送件時一併提交） |
| `destination_country_city` | 預計前往國家及城市 | string | 是 |
| `institution_name` | 預計前往學校或機構名稱 | string | 是 |
| `institution_address` | 預計前往學校或機構地址 | string | 否 |
| `institution_url` | 預計前往學校或機構網址 | string | 否 |
| `institution_allowance` | 預計前往學校或機構是否提供津貼 | boolean | 是 |
| `allowance_detail` | 請敘明提供那些津貼 | string | `institution_allowance=true` 時必填 |
| `applied_other_funding` | 是否有申請過其他計畫經費補助 | boolean | 是 |
| `other_funding_detail` | 請敘明申請過哪些計畫經費補助 | string | `applied_other_funding=true` 時必填 |

### 4.4 補助經費與活動規劃

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `requested_total` | 希望補助總金額 | number | 是 |
| `living_expense` | 生活費 | number | 否（預設 0） |
| `outbound_flight` | 機票(去)費用 | number | 否 |
| `return_flight` | 機票(回)費用 | number | 否 |
| `conference_registration_fee` | 參加研討會－報名費 | number | 否 |
| `activity_plan` | 活動規劃 | string | 否 |
| `other_requested_items` | 希望補助項目（多列） | `{ item_name, amount }[]` | 否 |

匯出時 `other_requested_items` 序列化為固定格式（例如 `項目:金額;項目:金額`），並可另附 `other_requested_items_json` 欄以利機械匯入。

### 4.5 月份執行規劃

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `monthly_plan` | 1～12 月規劃 | `Record<"1"…"12", string>` 或等價 | 是（允許填「無」） |

匯出展開為 `monthly_plan_1` … `monthly_plan_12`。

### 4.6 學生確認（臨時代替紙本第六節）

| code | 標籤 | 型別 | 必填 |
|------|------|------|------|
| `student_confirmed` | 已閱讀並同意申請學生確認條款 | boolean | 必須為 true 才可送件 |

紙本「學生簽名／系輔導老師確認／簽名」**本階段不收**；正式流程再補。

---

## 5. 官方下載資料

表單頁「資料下載」區提供下列檔案，**點連結即可開啟／下載**（不依賴 Google Drive）：

| 序 | 檔名 | 用途 |
|----|------|------|
| 0 | `0.自我檢核表.pdf` | 應繳交資料清單 |
| 1 | `1.海外研修切結書.pdf` | 出國前 |
| 2 | `2.海外活動家長同意書.pdf` | 出國前 |
| 3 | `3.海外活動計畫書.docx` | 出國前 |
| 4 | `4.海外研修學習紀錄表.docx` | 回國後 |
| 10 | `10.因公出國人員搭乘外國籍航空公司班機申請書.pdf` | 非本國籍航空時 |

資產置於 repo 受控路徑（建議 `public/temp-overseas/` 或 Worker 靜態資產），路由需可直接取得；MIME 正確；檔名供下載 Content-Disposition 使用安全檔名。

本階段：**只下載、不要求回傳上傳。**

---

## 6. 公開填寫流

### 路由

- 前端：`/temp/overseas`（`apply` surface，無 `StudentRouteGuard`）
- 可選：申請站首頁加導流入口至臨時表單（不開放其他分類對外宣傳）

### UX

1. 說明文案（臨時期僅收海外；至少兩項申請之正式規則暫不強制）
2. 資料下載區
3. 分節表單（資格 → 基本資料 → 規劃 → 經費 → 月份 → 確認）
4. 送出前明示：同學號若曾送過將**覆蓋**上一筆
5. 成功頁：顯示學號、送件／更新時間；**不提供**公開查詢舊資料

### API

`POST /api/hk/temp/overseas`

- Body：§4 欄位
- 行為：驗證 → upsert by `student_no` → 回傳 `{ ok, student_no, submitted_at, updated_at }`
- 錯誤：400 檢核失敗；429 rate limit；不回傳其他申請者資料

### 防濫用

- 依 IP 與 `student_no` 的 rate limit
- Cloudflare Turnstile
- 伺服端驗證型別、長度、身分證／Email／日期格式

---

## 7. 承辦列表與 Excel 匯出

### 權限

僅 `requireStaff()`：所有有效 staff／admin 可讀列表與匯出（本階段不做細類別 scope）。匯出必須寫 audit log。

### 後台頁

`/admin/temp-overseas`

- 列表：學號、姓名、Email、updated_at、voided 狀態
- 動作：匯出 Excel、單筆摘要、作廢／取消作廢（作廢列預設不匯出）

### 匯出

- `GET /api/hk/admin/temp/overseas/export.xlsx`
- 一列一筆最新（未作廢）送件
- Excel 第一列為穩定 `code` 表頭，第二列起為資料；中文對照以本 spec §4 為準
- 下載寫 audit log
- 含個資：僅 HTTPS＋已登入 staff

### 匯出欄位順序（摘要）

稽核欄（`id`,`schema_version`,`submitted_at`,`updated_at`）→ §4.1 → §4.2 → §4.3 → §4.4（含序列化 `other_requested_items`）→ `monthly_plan_1`…`12` → `student_confirmed`。

---

## 8. 正式站匯入（下一階段；契約先鎖定）

匯入工具不在本階段實作，但必須遵守：

1. 以 `student_no` 對應；無帳號才建立；**已存在不重設密碼**
2. 寫入個資與本期 `hk_period_student_profiles`（預設匯入即設 `confirmed_at`）
3. 建立／更新 `overseas_study` 申請與 answers；狀態預設 `submitted`；來源標記 `temp_overseas`（audit／備註）
4. 紙本簽核／切結等仍走正式補件流程
5. 產出成功／略過／失敗報告

欄位映射：本 spec §4 codes → 正式 profile／`overseas_study` field codes（名稱已刻意對齊現有海外表單常用 code，減少轉換）。

---

## 9. 風險與對策

| 風險 | 對策 |
|------|------|
| 公開灌水 | rate limit、Turnstile、伺服端檢核 |
| 個資外洩 | 無公開查詢；僅 staff 匯出；audit |
| 政策「至少兩項」 | 頁面說明；後端不強制 |
| 覆蓋損失 | 送件前提示；僅保留最新列（本階段不做完整 revision 歷史） |
| schema 漂移 | `schema_version`＋本契約；改欄位須同步匯出 |

---

## 10. 驗證清單

- [ ] `/temp/overseas` 免登入可開；6 檔可下載開啟
- [ ] 必填／條件必填／身分證與 Email 格式會擋
- [ ] 同學號二次送件覆蓋，列表與匯出僅一筆最新
- [ ] 成功頁不洩漏他人資料
- [ ] 短時間大量送件觸發 429
- [ ] 非 staff 無法列表／匯出
- [ ] staff 匯出欄位與 §4 契約一致
- [ ] 既有學生登入／後台申請流程無回歸（不因本通道改寫帳號或正式申請寫入）

---

## 11. 決策紀錄

| # | 決策 |
|---|------|
| 1 | 臨時公開通道，非軟開啟完整正式申請 |
| 2 | 完整個人／資格＋完整海外欄位（Word 範本） |
| 3 | 官方 6 檔只下載不強制上傳 |
| 4 | 公開 URL＋防濫用 |
| 5 | 同學號覆蓋更新 |
| 6 | 不新增 PB collection；D1 暫存 |
| 7 | 不碰學生帳號 |
| 8 | Excel 匯出本階段做；正式匯入工具下一階段 |
| 9 | 紙本第六節簽核暫以線上確認條款代替 |
