/**
 * Minimal Resend HTTP client for Cloudflare Workers.
 * Docs: https://resend.com/docs/api-reference/emails/send-email
 */

import type { WorkerEnv } from './http'

export type ResendMailInput = {
  to: string | string[]
  subject: string
  html: string
  text: string
  replyTo?: string
}

export type ResendMailResult =
  | { ok: true; id: string }
  | { ok: false; skipped?: boolean; error: string }

function fromAddress(env: WorkerEnv): { email: string; name: string } | null {
  const email = (env.HK_MAIL_FROM_EMAIL || '').trim()
  if (!email) return null
  const name = (env.HK_MAIL_FROM_NAME || '弘愛築夢申請系統').trim() || '弘愛築夢申請系統'
  return { email, name }
}

export function resendConfigured(env: WorkerEnv): boolean {
  const provider = (env.HK_MAIL_PROVIDER || '').trim().toLowerCase()
  if (provider && provider !== 'resend') return false
  return Boolean((env.RESEND_API_KEY || '').trim() && fromAddress(env))
}

export async function sendResendMail(
  env: WorkerEnv,
  input: ResendMailInput,
): Promise<ResendMailResult> {
  const apiKey = (env.RESEND_API_KEY || '').trim()
  const from = fromAddress(env)
  if (!apiKey || !from) {
    return { ok: false, skipped: true, error: 'mail_provider_not_configured' }
  }

  const provider = (env.HK_MAIL_PROVIDER || 'resend').trim().toLowerCase()
  if (provider !== 'resend' && provider !== '') {
    return { ok: false, skipped: true, error: `mail_provider_${provider}` }
  }

  const to = Array.isArray(input.to) ? input.to : [input.to]
  const recipients = to.map((item) => item.trim().toLowerCase()).filter(Boolean)
  if (recipients.length === 0) {
    return { ok: false, error: 'missing_recipient' }
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${from.name} <${from.email}>`,
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
    })

    const body = (await response.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null

    if (!response.ok) {
      return {
        ok: false,
        error: body?.message || body?.name || `resend_http_${response.status}`,
      }
    }

    return { ok: true, id: body?.id || '' }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'resend_network_error',
    }
  }
}
