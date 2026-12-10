/**
 * SurveyCake-style confirmation emails after temp overseas form submit.
 */

import type { WorkerEnv } from './http'
import { sendResendMail, resendConfigured } from './resend'
import type { TempOverseasPayload } from './temp-overseas'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function yesNo(value: boolean): string {
  return value ? '是' : '否'
}

function money(value: number): string {
  return Number.isFinite(value) ? String(value) : '0'
}

function maskIdentity(value: string): string {
  const raw = value.trim().toUpperCase()
  if (raw.length < 5) return '（已填寫）'
  return `${raw.slice(0, 2)}****${raw.slice(-3)}`
}

function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  return match ? `${match[1]}/${match[2]}/${match[3]}` : iso || '—'
}

type FieldRow = { label: string; value: string }

function buildFieldRows(payload: TempOverseasPayload): FieldRow[] {
  const otherItems =
    payload.other_requested_items.length > 0
      ? payload.other_requested_items
          .map((item) => `${item.item_name}：${money(item.amount)}`)
          .join('；')
      : '無'

  const monthly = Object.entries(payload.monthly_plan)
    .map(([month, text]) => `${month}月：${text || '無'}`)
    .join('\n')

  return [
    { label: '申請身分', value: payload.application_identity_types.join('、') || '—' },
    { label: '身心障礙(級距)', value: payload.disability_level || '—' },
    {
      label: '獲教育部弱勢助學金補助級別(所得級距)',
      value: payload.weak_aid_level || '—',
    },
    {
      label: '其他特殊通過單位',
      value: payload.special_approving_unit || '—',
    },
    {
      label: '單位通過證明',
      value: payload.special_proof?.name ? `已上傳：${payload.special_proof.name}` : '—',
    },
    { label: '曾經申請弘愛築夢助學金嗎？', value: yesNo(payload.has_applied_before) },
    {
      label: '申請類別（含海外研修）',
      value: payload.other_applied_categories.join('、') || '—',
    },
    { label: '姓名', value: payload.name },
    { label: '學號', value: payload.student_no },
    { label: '身分證字號', value: maskIdentity(payload.identity_number) },
    { label: '性別', value: payload.gender },
    { label: '部別', value: payload.division },
    { label: '制別', value: payload.program_type },
    { label: '年級', value: payload.grade },
    { label: '科系', value: payload.department_name },
    { label: '連絡電話', value: payload.phone },
    { label: 'LINE ID', value: payload.line_id || '—' },
    { label: 'EMAIL', value: payload.email },
    {
      label: '已建置銀行或郵局帳號',
      value: yesNo(payload.bank_account_registered),
    },
    {
      label: '無法提供銀行帳號原因',
      value: payload.bank_account_note || '—',
    },
    { label: '目標（出國目的）', value: payload.overseas_goal || '—' },
    {
      label: '其他國際交流活動詳述',
      value: payload.international_activity_detail || '—',
    },
    { label: '預計出國時間', value: formatDate(payload.departure_date) },
    { label: '預計回國時間', value: formatDate(payload.return_date) },
    { label: '共計天數', value: String(payload.total_days || '—') },
    { label: '預計前往國家及城市', value: payload.destination_country_city || '—' },
    { label: '機構名稱', value: payload.institution_name || '—' },
    { label: '機構地址', value: payload.institution_address || '—' },
    { label: '機構網址', value: payload.institution_url || '—' },
    { label: '機構是否提供津貼', value: yesNo(payload.institution_allowance) },
    { label: '津貼說明', value: payload.allowance_detail || '—' },
    {
      label: '是否申請過其他計畫經費補助',
      value: yesNo(payload.applied_other_funding),
    },
    { label: '其他經費說明', value: payload.other_funding_detail || '—' },
    { label: '希望補助總金額', value: money(payload.requested_total) },
    { label: '生活費', value: money(payload.living_expense) },
    { label: '機票（去程）', value: money(payload.outbound_flight) },
    { label: '機票（回程）', value: money(payload.return_flight) },
    { label: '參加研討會－報名費', value: money(payload.conference_registration_fee) },
    { label: '活動規劃', value: payload.activity_plan || '—' },
    { label: '其他希望補助項目', value: otherItems },
    { label: '月份執行規劃', value: monthly },
  ]
}

function renderText(rows: FieldRow[], intro: string): string {
  const lines = rows.map((row) => `${row.label}\n${row.value || '—'}`)
  return `${intro}\n\n${lines.join('\n\n')}\n`
}

function renderHtml(rows: FieldRow[], title: string, intro: string): string {
  const items = rows
    .map(
      (row) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #e8e8e8;vertical-align:top;">
          <div style="font-size:12px;font-weight:700;color:#222;margin-bottom:4px;">${escapeHtml(row.label)}</div>
          <div style="font-size:14px;color:#333;white-space:pre-wrap;line-height:1.5;">${escapeHtml(row.value || '—')}</div>
        </td>
      </tr>`,
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,'Microsoft JhengHei',sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:8px;padding:28px 24px;">
          <tr>
            <td>
              <div style="font-size:13px;color:#666;margin-bottom:8px;">弘愛築夢申請系統</div>
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#111;">${escapeHtml(title)}</h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#444;">${escapeHtml(intro)}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${items}</table>
              <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#888;">
                本信由系統自動寄出，請勿直接回覆。若有疑問請洽課指組（分機 1502／毓麟館 H101）。
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export async function sendTempOverseasSubmitMails(
  env: WorkerEnv,
  payload: TempOverseasPayload,
  meta: { submitted_at: string; updated_at: string },
): Promise<void> {
  if (!resendConfigured(env)) {
    console.warn('[temp-overseas-mail] skipped: Resend not configured')
    return
  }

  const rows = buildFieldRows(payload)
  rows.unshift(
    { label: '送件時間', value: meta.submitted_at },
    { label: '更新時間', value: meta.updated_at },
  )

  const applicantIntro =
    '謝謝您填寫海外研修申請。我們已收到您的回覆，以下是您送出的內容摘要，請妥善保存。'
  const applicantSubject = `弘愛築夢｜已收到您的海外研修申請（${payload.student_no}）`
  const applicantHtml = renderHtml(rows, '已經收到您的回覆', applicantIntro)
  const applicantText = renderText(rows, applicantIntro)

  const staffIntro = `有一筆海外研修臨時申請已送出／更新。\n姓名：${payload.name}\n學號：${payload.student_no}\nEMAIL：${payload.email}`
  const staffSubject = `【海外研修新送出】${payload.student_no} ${payload.name}`
  const staffHtml = renderHtml(rows, '收到新的海外研修申請', staffIntro)
  const staffText = renderText(rows, staffIntro)

  const notifyRaw =
    (env.HK_TEMP_OVERSEAS_NOTIFY_EMAIL || 'hizm@hk.edu.tw').trim() || 'hizm@hk.edu.tw'
  const staffRecipients = notifyRaw
    .split(/[,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)

  const applicantResult = await sendResendMail(env, {
    to: payload.email,
    subject: applicantSubject,
    html: applicantHtml,
    text: applicantText,
  })
  if (!applicantResult.ok) {
    console.error('[temp-overseas-mail] applicant mail failed', applicantResult.error)
  }

  const staffResult = await sendResendMail(env, {
    to: staffRecipients,
    subject: staffSubject,
    html: staffHtml,
    text: staffText,
  })
  if (!staffResult.ok) {
    console.error('[temp-overseas-mail] staff mail failed', staffResult.error)
  }
}
