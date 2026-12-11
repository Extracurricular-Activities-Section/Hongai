/**
 * Minimal confirmation emails after temp overseas form submit (privacy-minimized).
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

function renderHtml(title: string, intro: string, rows: Array<{ label: string; value: string }>): string {
  const body = rows
    .map(
      (row) =>
        `<tr><th align="left" style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(row.label)}</th><td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(row.value)}</td></tr>`,
    )
    .join('')
  return `<!doctype html><html><body style="font-family:sans-serif;color:#111">
<h1 style="font-size:18px">${escapeHtml(title)}</h1>
<p>${escapeHtml(intro)}</p>
<table style="border-collapse:collapse;width:100%;max-width:640px">${body}</table>
<p style="color:#666;font-size:12px">請勿在電子郵件回覆敏感個人資料。如有疑問請洽課指組分機 1506。</p>
</body></html>`
}

function renderText(intro: string, rows: Array<{ label: string; value: string }>): string {
  return `${intro}\n\n${rows.map((row) => `${row.label}：${row.value}`).join('\n')}\n`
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

  const applicantRows = [
    { label: '姓名', value: payload.name },
    { label: '學號', value: payload.student_no },
    { label: '送件時間', value: meta.submitted_at },
  ]
  const applicantIntro =
    '謝謝您填寫海外研修申請，我們已收到您的送件。完整欄位內容請以您列印／另存的申請表為準，或洽課指組查詢。本信不含身分證字號、特殊身分細節與附件。'
  const applicantSubject = `弘愛築夢｜已收到海外研修申請（${payload.student_no}）`

  const staffRows = [
    { label: '姓名', value: payload.name },
    { label: '學號', value: payload.student_no },
    { label: 'EMAIL', value: payload.email },
    { label: '送件時間', value: meta.submitted_at },
  ]
  const staffIntro =
    '有一筆海外研修臨時申請已送出。完整內容請登入管理系統檢視（本信刻意省略敏感欄位）。'
  const staffSubject = `【海外研修新送出】${payload.student_no} ${payload.name}`

  const notifyRaw =
    (env.HK_TEMP_OVERSEAS_NOTIFY_EMAIL || 'hizm@hk.edu.tw').trim() || 'hizm@hk.edu.tw'
  const staffRecipients = notifyRaw
    .split(/[,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)

  const applicantResult = await sendResendMail(env, {
    to: payload.email,
    subject: applicantSubject,
    html: renderHtml('已經收到您的回覆', applicantIntro, applicantRows),
    text: renderText(applicantIntro, applicantRows),
  })
  if (!applicantResult.ok) {
    console.error('[temp-overseas-mail] applicant mail failed', applicantResult.error)
  }

  const staffResult = await sendResendMail(env, {
    to: staffRecipients,
    subject: staffSubject,
    html: renderHtml('收到新的海外研修申請', staffIntro, staffRows),
    text: renderText(staffIntro, staffRows),
  })
  if (!staffResult.ok) {
    console.error('[temp-overseas-mail] staff mail failed', staffResult.error)
  }
}
