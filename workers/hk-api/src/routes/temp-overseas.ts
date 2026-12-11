/**
 * Public temporary overseas form submit (no student account writes).
 * POST /api/hk/temp/overseas
 * GET  /api/hk/temp/overseas/config
 *
 * Processing order (FINAL-008):
 * method/route → ingress RL → Content-Type/body stream → envelope → Turnstile
 * → RSA/AES decrypt → payload validate → ownership → app RL → at-rest encrypt → D1
 */

import { jsonNoStore, type WorkerEnv } from '../lib/http'
import { encryptPayloadForStorage } from '../lib/temp-overseas-at-rest'
import { sendTempOverseasSubmitMails } from '../lib/temp-overseas-mail'
import {
  assertTransportEnvelopeBounds,
  decryptTempOverseasBody,
  getTempOverseasPublicJwk,
  isEncryptedTempOverseasBody,
} from '../lib/temp-overseas-crypto'
import {
  TEMP_OVERSEAS_SCHEMA_VERSION,
  TEMP_OVERSEAS_TURNSTILE_ACTION,
  assertTempOverseasAppRateLimit,
  assertTempOverseasIpRateLimit,
  cleanupExpiredRateLimits,
  clientMeta,
  getTempOverseasPublicConfig,
  hashIp,
  parseAndValidateTempOverseas,
  readTempOverseasBodyLimited,
  requireTempOverseasPepper,
  TempOverseasHttpError,
  turnstileExpectedHostnames,
  verifyTurnstile,
} from '../lib/temp-overseas'

function newId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

export async function handleTempOverseas(
  request: Request,
  env: WorkerEnv,
  path: string,
  ctx?: ExecutionContext,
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
    const pepper = requireTempOverseasPepper(env.HK_IDENTITY_PEPPER)

    // Cheap ingress throttle before reading / decrypting large bodies.
    await assertTempOverseasIpRateLimit(env.TEMP_OVERSEAS_DB, pepper, meta.ip)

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
    assertTransportEnvelopeBounds(body)

    // SEC / FINAL-005/007: fail closed — production submissions require Turnstile.
    const turnstileSecret = env.HK_TURNSTILE_SECRET_KEY?.trim()
    if (!turnstileSecret) {
      throw new TempOverseasHttpError(500, '臨時表單服務未設定')
    }

    // Outer token preferred (FINAL-008); fall back to legacy inner token only after decrypt.
    let outerToken = typeof body.turnstile_token === 'string' ? body.turnstile_token.trim() : ''
    if (outerToken) {
      const ok = await verifyTurnstile(outerToken, turnstileSecret, meta.ip, {
        expectedHostnames: turnstileExpectedHostnames(env),
        expectedAction: TEMP_OVERSEAS_TURNSTILE_ACTION,
      })
      if (!ok) throw new TempOverseasHttpError(400, '驗證失敗，請重試')
    }

    const decrypted = await decryptTempOverseasBody(env, body)
    const raw =
      decrypted && typeof decrypted === 'object' && !Array.isArray(decrypted)
        ? (decrypted as Record<string, unknown>)
        : {}

    if (!outerToken) {
      const innerToken = String(raw.turnstile_token || '').trim()
      if (!innerToken) throw new TempOverseasHttpError(400, '請完成驗證')
      const ok = await verifyTurnstile(innerToken, turnstileSecret, meta.ip, {
        expectedHostnames: turnstileExpectedHostnames(env),
        expectedAction: TEMP_OVERSEAS_TURNSTILE_ACTION,
      })
      if (!ok) throw new TempOverseasHttpError(400, '驗證失敗，請重試')
    }

    const payload = parseAndValidateTempOverseas(decrypted)

    // FINAL-001: student_no alone is not ownership — reject if an active row exists.
    const existing = await env.TEMP_OVERSEAS_DB.prepare(
      `SELECT id FROM temp_overseas_submissions
       WHERE student_no = ? AND voided_at IS NULL
       LIMIT 1`,
    )
      .bind(payload.student_no)
      .first<{ id: string }>()
    if (existing?.id) {
      throw new TempOverseasHttpError(
        409,
        '此學號已有有效申請。如需更正，請聯絡課指組職員作廢後再送出。',
      )
    }

    await assertTempOverseasAppRateLimit(
      env.TEMP_OVERSEAS_DB,
      pepper,
      meta.ip,
      payload.student_no,
    )

    const client_ip_hash = meta.ip ? await hashIp(meta.ip, pepper) : ''
    const now = new Date().toISOString()
    const id = newId()
    const payload_json = await encryptPayloadForStorage(env, payload, id)
    const submitted_at = now
    const updated_at = now

    try {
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
    } catch (insertError) {
      // Unique active index race → treat as conflict.
      const message = insertError instanceof Error ? insertError.message : ''
      if (/UNIQUE|constraint/i.test(message)) {
        throw new TempOverseasHttpError(
          409,
          '此學號已有有效申請。如需更正，請聯絡課指組職員作廢後再送出。',
        )
      }
      throw insertError
    }

    if (ctx) {
      ctx.waitUntil(
        cleanupExpiredRateLimits(env.TEMP_OVERSEAS_DB).catch(() => 0),
      )
    }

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
          : error.status === 413
            ? 'payload_too_large'
            : error.status === 409
              ? 'conflict'
              : error.status === 415
                ? 'unsupported_media_type'
                : 'bad_request'
      return jsonNoStore({ error: code, message: error.message }, { status: error.status })
    }
    console.error('[temp-overseas] submit failed', error instanceof Error ? error.name : 'unknown')
    return jsonNoStore({ error: 'server_error', message: '送出失敗，請稍後再試' }, { status: 500 })
  }
}
