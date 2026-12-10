/**
 * Public temporary overseas form submit (no student account writes).
 * POST /api/hk/temp/overseas
 */

import { json, type WorkerEnv } from '../lib/http'
import { sendTempOverseasSubmitMails } from '../lib/temp-overseas-mail'
import {
  TEMP_OVERSEAS_SCHEMA_VERSION,
  assertTempOverseasRateLimit,
  clientMeta,
  hashIp,
  parseAndValidateTempOverseas,
  TempOverseasHttpError,
  verifyTurnstile,
} from '../lib/temp-overseas'

function newId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

export async function handleTempOverseas(
  request: Request,
  env: WorkerEnv,
  path: string,
): Promise<Response | null> {
  if (path !== '/api/hk/temp/overseas' || request.method !== 'POST') return null

  if (!env.TEMP_OVERSEAS_DB) {
    return json({ error: 'misconfigured', message: '臨時表單服務未設定' }, { status: 500 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad_request', message: '請求格式錯誤' }, { status: 400 })
  }

  const meta = clientMeta(request)
  const raw = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}

  try {
    if (env.HK_TURNSTILE_SECRET_KEY) {
      const token = String(raw.turnstile_token || '').trim()
      if (!token) throw new TempOverseasHttpError(400, '請完成驗證')
      const ok = await verifyTurnstile(token, env.HK_TURNSTILE_SECRET_KEY, meta.ip)
      if (!ok) throw new TempOverseasHttpError(400, '驗證失敗，請重試')
    }

    const payload = parseAndValidateTempOverseas(body)
    assertTempOverseasRateLimit(meta.ip, payload.student_no)

    const pepper = env.HK_IDENTITY_PEPPER || 'temp-overseas-dev'
    const client_ip_hash = meta.ip ? await hashIp(meta.ip, pepper) : ''
    const now = new Date().toISOString()
    const payload_json = JSON.stringify(payload)

    const existing = await env.TEMP_OVERSEAS_DB.prepare(
      `SELECT id, submitted_at FROM temp_overseas_submissions WHERE student_no = ?`,
    )
      .bind(payload.student_no)
      .first<{ id: string; submitted_at: string }>()

    let id: string
    let submitted_at: string
    let updated_at: string

    if (existing?.id) {
      id = existing.id
      submitted_at = existing.submitted_at
      updated_at = now
      await env.TEMP_OVERSEAS_DB.prepare(
        `UPDATE temp_overseas_submissions
         SET payload_json = ?, schema_version = ?, student_confirmed = 1,
             updated_at = ?, client_ip_hash = ?, user_agent = ?,
             voided_at = NULL, voided_by_staff_id = NULL
         WHERE id = ?`,
      )
        .bind(
          payload_json,
          TEMP_OVERSEAS_SCHEMA_VERSION,
          updated_at,
          client_ip_hash,
          meta.user_agent,
          id,
        )
        .run()
    } else {
      id = newId()
      submitted_at = now
      updated_at = now
      await env.TEMP_OVERSEAS_DB.prepare(
        `INSERT INTO temp_overseas_submissions (
           id, student_no, payload_json, schema_version, student_confirmed,
           submitted_at, updated_at, client_ip_hash, user_agent
         ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          payload.student_no,
          payload_json,
          TEMP_OVERSEAS_SCHEMA_VERSION,
          submitted_at,
          updated_at,
          client_ip_hash,
          meta.user_agent,
        )
        .run()
    }

    // Best-effort confirmation emails (applicant + staff). Never fail the submit.
    try {
      await sendTempOverseasSubmitMails(env, payload, { submitted_at, updated_at })
    } catch (mailError) {
      console.error(
        '[temp-overseas] mail notify failed',
        mailError instanceof Error ? mailError.name : 'unknown',
      )
    }

    return json({
      ok: true,
      student_no: payload.student_no,
      submitted_at,
      updated_at,
    })
  } catch (error) {
    if (error instanceof TempOverseasHttpError) {
      return json({ error: 'bad_request', message: error.message }, { status: error.status })
    }
    console.error('[temp-overseas] submit failed', error instanceof Error ? error.name : 'unknown')
    return json({ error: 'server_error', message: '送出失敗，請稍後再試' }, { status: 500 })
  }
}
