/**
 * AES-256-GCM at-rest encryption for temp overseas payload_json.
 * v2 binds ciphertext to record id via AES-GCM AAD.
 * v1 envelopes (no AAD) and legacy plaintext remain readable until migrated.
 */

import type { WorkerEnv } from './http'
import { TempOverseasHttpError, type TempOverseasPayload } from './temp-overseas'

export const AT_REST_KID_V1 = 'k1'
const AT_REST_MARKER = 'd1'

type AtRestEnvelopeV1 = {
  _enc: typeof AT_REST_MARKER
  v: 1
  kid: string
  iv: string
  ct: string
}

type AtRestEnvelopeV2 = {
  _enc: typeof AT_REST_MARKER
  v: 2
  kid: string
  iv: string
  ct: string
}

type AtRestEnvelope = AtRestEnvelopeV1 | AtRestEnvelopeV2

function b64ToBytes(b64: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64) || b64.length % 4 !== 0) {
    throw new TempOverseasHttpError(500, '申請資料損毀')
  }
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

/** Optional secondary keys for rotation: JSON map kid → base64(32). */
function parseKeyring(env: WorkerEnv): Map<string, Uint8Array> {
  const map = new Map<string, Uint8Array>()
  const primary = parseDataKey(env.HK_TEMP_OVERSEAS_DATA_KEY)
  if (primary) map.set(AT_REST_KID_V1, primary)

  const ringRaw = env.HK_TEMP_OVERSEAS_DATA_KEYRING?.trim()
  if (ringRaw) {
    try {
      const parsed = JSON.parse(ringRaw) as Record<string, unknown>
      for (const [kid, value] of Object.entries(parsed)) {
        if (typeof value !== 'string') continue
        const bytes = parseDataKey(value)
        if (bytes) map.set(kid, bytes)
      }
    } catch {
      // ignore malformed ring; primary key still used
    }
  }
  return map
}

function isAtRestEnvelope(value: unknown): value is AtRestEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const raw = value as Record<string, unknown>
  return (
    raw._enc === AT_REST_MARKER &&
    (raw.v === 1 || raw.v === 2) &&
    typeof raw.kid === 'string' &&
    typeof raw.iv === 'string' &&
    typeof raw.ct === 'string'
  )
}

function aadForRecord(recordId: string): Uint8Array {
  return new TextEncoder().encode(`temp_overseas|v2|${recordId}`)
}

async function importAesKey(rawKey: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBufferSource(rawKey), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
}

/** Encrypt payload for D1 persistence (v2 + AAD). Fails closed when data key missing. */
export async function encryptPayloadForStorage(
  env: WorkerEnv,
  payload: TempOverseasPayload,
  recordId: string,
): Promise<string> {
  const keyring = parseKeyring(env)
  const keyBytes = keyring.get(AT_REST_KID_V1)
  if (!keyBytes) {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }
  if (!recordId || recordId.length > 64) {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }
  const key = await importAesKey(keyBytes)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: asBufferSource(aadForRecord(recordId)) },
    key,
    plain,
  )
  const envelope: AtRestEnvelopeV2 = {
    _enc: AT_REST_MARKER,
    v: 2,
    kid: AT_REST_KID_V1,
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ctBuf)),
  }
  return JSON.stringify(envelope)
}

/**
 * Decrypt stored payload_json.
 * Legacy plaintext / v1 (no AAD) / v2 (AAD bound to record id).
 */
export async function decryptPayloadFromStorage(
  env: WorkerEnv,
  stored: string,
  recordId: string,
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

  const keyring = parseKeyring(env)
  const keyBytes = keyring.get(parsed.kid)
  if (!keyBytes) {
    throw new TempOverseasHttpError(500, '申請資料金鑰版本不支援')
  }

  const iv = b64ToBytes(parsed.iv)
  const ct = b64ToBytes(parsed.ct)
  if (iv.byteLength !== 12) {
    throw new TempOverseasHttpError(500, '申請資料損毀')
  }

  try {
    const key = await importAesKey(keyBytes)
    const plainBuf =
      parsed.v === 2
        ? await crypto.subtle.decrypt(
            {
              name: 'AES-GCM',
              iv: asBufferSource(iv),
              additionalData: asBufferSource(aadForRecord(recordId)),
            },
            key,
            asBufferSource(ct),
          )
        : await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: asBufferSource(iv) },
            key,
            asBufferSource(ct),
          )
    return JSON.parse(new TextDecoder().decode(plainBuf)) as TempOverseasPayload
  } catch {
    throw new TempOverseasHttpError(500, '申請資料解密失敗')
  }
}

/** True when stored value is still plaintext JSON (no at-rest envelope). */
export function isLegacyPlaintextPayload(stored: string): boolean {
  try {
    const parsed = JSON.parse(stored) as unknown
    return !isAtRestEnvelope(parsed)
  } catch {
    return false
  }
}
