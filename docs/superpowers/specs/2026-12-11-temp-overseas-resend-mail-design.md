# 臨時海外研修表 — 送出確認信（Resend）

核准日期：2026-12-11

## 行為

- 觸發：`POST /api/hk/temp/overseas` 寫入 D1 成功後
- 申請人：表單 EMAIL，SurveyCake 風格欄位摘要
- 承辦：`HK_TEMP_OVERSEAS_NOTIFY_EMAIL`（預設 `hizm@hk.edu.tw`）
- 寄信失敗不擋送出；身分證遮罩；不附特殊證明檔

## Provider

- `HK_MAIL_PROVIDER=resend`
- `RESEND_API_KEY`（secret）
- `HK_MAIL_FROM_EMAIL`／`HK_MAIL_FROM_NAME`

## 實作

- `workers/hk-api/src/lib/resend.ts`
- `workers/hk-api/src/lib/temp-overseas-mail.ts`
- `workers/hk-api/src/routes/temp-overseas.ts`
