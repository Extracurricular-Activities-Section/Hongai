/**
 * Public temporary overseas form submit (no student account writes).
 * POST /api/hk/temp/overseas
 * GET  /api/hk/temp/overseas/config
 */

import { jsonNoStore, type WorkerEnv } from '../lib/http'
import { encryptPayloadForStorage } from '../lib/temp-overseas-at-rest'
import { sendTempOverseasSubmitMails } from '../lib/temp-overseas-mail'
import {
  decryptTempOverseasBody,
  getTempOverseasPublicJwk,
  isEncryptedTempOverseasBody,
} from '../lib/temp-overseas-crypto'
import {
  TEMP_OVERSEAS_SCHEMA_VERSION,
  assertTempOverseasIpRateLimit,
  assertTempOverseasRateLimit,
  clientMeta,
  getTempOverseasPublicConfig,
  hashIp,
  parseAndValidateTempOverseas,
  readTempOverseasBodyLimited,
  requireTempOverseasPepper,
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
  if (path === '/api/hk/temp/overseas/config' && request.method === 'GET') {
    return jsonNoStore(getTempOverseasPublicConfig(env, getTempOverseasPublicJwk(env)))
  }

  if (path !== '/api/hk/temp/overseas' || request.method !== 'POST') return null

  if (!env.TEMP_OVERSEAS_DB) {
    return jsonNoStore({ error: 'misconfigured', message: '臨時表單服務未設定' }, { status: 500 })
  }

  const meta = clientMeta(request)

  try {
    // Throttle before reading / decrypting large bodies.
    await assertTempOverseasIpRateLimit(env.TEMP_OVERSEAS_DB, meta.ip)

    const rawText = await readTempOverseasBodyLimited(request)
    let body: unknown
    try {
      body = JSON.parse(rawText) as unknown
    } catch {
      throw new TempOverseasHttpError(400, '請求格式錯誤')
    }

    const gate = getTempOverseasPublicConfig(env, getTempOverseasPublicJwk(env))
    if (!gate.open) {
      throw new TempOverseasHttpError(403, gate.message || '表單目前未開放')
    }
    if (!gate.crypto) {
      throw new TempOverseasHttpError(500, '臨時表單服務未設定')
    }
    if (!isEncryptedTempOverseasBody(body)) {
      throw new TempOverseasHttpError(400, '請使用加密通道送出')
    }

    // SEC-005: fail closed — production submissions require Turnstile.
    const turnstileSecret = env.HK_TURNSTILE_SECRET_KEY?.trim()
    if (!turnstileSecret) {
      throw new TempOverseasHttpError(500, '臨時表單服務未設定')
    }

    const decrypted = await decryptTempOverseasBody(env, body)
    const raw =
      decrypted && typeof decrypted === 'object' && !Array.isArray(decrypted)
        ? (decrypted as Record<string, unknown>)
        : {}

    const token = String(raw.turnstile_token || '').trim()
    if (!token) throw new TempOverseasHttpError(400, '請完成驗證')
    const ok = await verifyTurnstile(token, turnstileSecret, meta.ip)
    if (!ok) throw new TempOverseasHttpError(400, '驗證失敗，請重試')

    const payload = parseAndValidateTempOverseas(decrypted)
    await assertTempOverseasRateLimit(env.TEMP_OVERSEAS_DB, meta.ip, payload.student_no)

    // SEC-003: student_no alone is not ownership — reject while an active row exists.
    const existingActive = await env.TEMP_OVERSEAS_DB.prepare(
      `SELECT id FROM temp_overseas_submissions
       WHERE student_no = ? AND voided_at IS NULL
       LIMIT 1`,
    )
      .bind(payload.student_no)
      .first<{ id: string }>()
    if (existingActive?.id) {
      throw new TempOverseasHttpError(
        409,
        '此學號已有有效申請。如需更正，請洽課指組（分機 1506）作廢後再送。',
      )
    }

    const pepper = requireTempOverseasPepper(env.HK_IDENTITY_PEPPER)
    const client_ip_hash = meta.ip ? await hashIp(meta.ip, pepper) : ''
    const now = new Date().toISOString()
    const payload_json = await encryptPayloadForStorage(env, payload)
    const id = newId()
    const submitted_at = now
    const updated_at = now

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

    try {
      await sendTempOverseasSubmitMails(env, payload, { submitted_at, updated_at })
    } catch (mailError) {
      console.error(
        '[temp-overseas] mail notify failed',
        mailError instanceof Error ? mailError.name : 'unknown',
      )
    }

    return jsonNoStore({
      ok: true,
      student_no: payload.student_no,
      submitted_at,
      updated_at,
    })
  } catch (error) {
    if (error instanceof TempOverseasHttpError) {
      const code =
        error.status === 429
          ? 'rate_limited'
          : error.status === 409
            ? 'conflict'
            : error.status === 413
              ? 'payload_too_large'
              : 'bad_request'
      return jsonNoStore({ error: code, message: error.message }, { status: error.status })
    }
    console.error('[temp-overseas] submit failed', error instanceof Error ? error.name : 'unknown')
    return jsonNoStore({ error: 'server_error', message: '送出失敗，請稍後再試' }, { status: 500 })
  }
}
