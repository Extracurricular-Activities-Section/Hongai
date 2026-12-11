/**
 * AES-256-GCM at-rest encryption for temp overseas payload_json.
 * Legacy plaintext JSON rows remain readable (compatibility).
 */

import type { WorkerEnv } from './http'
import { TempOverseasHttpError, type TempOverseasPayload } from './temp-overseas'

export const AT_REST_KID_V1 = 'k1'
const AT_REST_MARKER = 'd1'

type AtRestEnvelope = {
  _enc: typeof AT_REST_MARKER
  v: 1
  kid: string
  iv: string
  ct: string
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

function asBufferSource(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function parseDataKey(raw: string | undefined): Uint8Array | null {
  const text = raw?.trim()
  if (!text) return null
  try {
    const bytes = b64ToBytes(text)
    return bytes.byteLength === 32 ? bytes : null
  } catch {
    return null
  }
}

function isAtRestEnvelope(value: unknown): value is AtRestEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const raw = value as Record<string, unknown>
  return (
    raw._enc === AT_REST_MARKER &&
    raw.v === 1 &&
    typeof raw.kid === 'string' &&
    typeof raw.iv === 'string' &&
    typeof raw.ct === 'string'
  )
}

async function importAesKey(rawKey: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBufferSource(rawKey), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
}

/** Encrypt payload for D1 persistence. Fails closed when data key missing. */
export async function encryptPayloadForStorage(
  env: WorkerEnv,
  payload: TempOverseasPayload,
): Promise<string> {
  const keyBytes = parseDataKey(env.HK_TEMP_OVERSEAS_DATA_KEY)
  if (!keyBytes) {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }
  const key = await importAesKey(keyBytes)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  const envelope: AtRestEnvelope = {
    _enc: AT_REST_MARKER,
    v: 1,
    kid: AT_REST_KID_V1,
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ctBuf)),
  }
  return JSON.stringify(envelope)
}

/**
 * Decrypt stored payload_json.
 * Legacy plaintext rows (no _enc marker) are accepted for backward compatibility.
 */
export async function decryptPayloadFromStorage(
  env: WorkerEnv,
  stored: string,
): Promise<TempOverseasPayload> {
  let parsed: unknown
  try {
    parsed = JSON.parse(stored) as unknown
  } catch {
    throw new TempOverseasHttpError(500, '申請資料損毀')
  }

  if (!isAtRestEnvelope(parsed)) {
    return parsed as TempOverseasPayload
  }

  const keyBytes = parseDataKey(env.HK_TEMP_OVERSEAS_DATA_KEY)
  if (!keyBytes) {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }
  if (parsed.kid !== AT_REST_KID_V1) {
    throw new TempOverseasHttpError(500, '申請資料金鑰版本不支援')
  }

  try {
    const key = await importAesKey(keyBytes)
    const iv = b64ToBytes(parsed.iv)
    const ct = b64ToBytes(parsed.ct)
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asBufferSource(iv) },
      key,
      asBufferSource(ct),
    )
    return JSON.parse(new TextDecoder().decode(plainBuf)) as TempOverseasPayload
  } catch {
    throw new TempOverseasHttpError(500, '申請資料解密失敗')
  }
}
