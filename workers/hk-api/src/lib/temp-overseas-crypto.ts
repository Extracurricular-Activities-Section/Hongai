/**
 * Hybrid encryption for public temp-overseas submit:
 * RSA-OAEP-256 wraps AES-256-GCM key; payload is AES-GCM ciphertext.
 */

import type { WorkerEnv } from './http'
import { TempOverseasHttpError } from './temp-overseas'

export const TEMP_OVERSEAS_ENC_V1 = 'v1'

/** Max sizes for transport envelope fields (bytes after base64 decode). */
const MAX_EK_BYTES = 512
const MAX_CT_BYTES = 2_800_000
const EXPECTED_IV_BYTES = 12
const EXPECTED_AES_KEY_BYTES = 32

export type TempOverseasEncryptedBody = {
  enc: typeof TEMP_OVERSEAS_ENC_V1
  ek: string
  iv: string
  ct: string
  /** Outer Turnstile token — verified before RSA decrypt (FINAL-008). */
  turnstile_token?: string
}

function b64ToBytes(b64: string): Uint8Array {
  if (typeof b64 !== 'string' || !b64 || b64.length > 4_000_000) {
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(b64) || b64.replace(/\s+/g, '').length % 4 !== 0) {
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
  try {
    const bin = atob(b64.replace(/\s+/g, ''))
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
}

function asBufferSource(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

export function isEncryptedTempOverseasBody(body: unknown): body is TempOverseasEncryptedBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false
  const raw = body as Record<string, unknown>
  return (
    raw.enc === TEMP_OVERSEAS_ENC_V1 &&
    typeof raw.ek === 'string' &&
    typeof raw.iv === 'string' &&
    typeof raw.ct === 'string'
  )
}

/** Reject oversized / malformed envelopes before RSA decrypt. */
export function assertTransportEnvelopeBounds(envelope: TempOverseasEncryptedBody): void {
  if (envelope.enc !== TEMP_OVERSEAS_ENC_V1) {
    throw new TempOverseasHttpError(400, '不支援的加密版本')
  }
  if (envelope.ek.length > 1024 || envelope.iv.length > 64 || envelope.ct.length > 4_000_000) {
    throw new TempOverseasHttpError(413, '請求內容過大')
  }
  const iv = b64ToBytes(envelope.iv)
  if (iv.byteLength !== EXPECTED_IV_BYTES) {
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
  const ek = b64ToBytes(envelope.ek)
  if (ek.byteLength === 0 || ek.byteLength > MAX_EK_BYTES) {
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
  const ct = b64ToBytes(envelope.ct)
  if (ct.byteLength === 0 || ct.byteLength > MAX_CT_BYTES) {
    throw new TempOverseasHttpError(413, '請求內容過大')
  }
}

function parsePrivateJwk(raw: string | undefined): JsonWebKey | null {
  const text = raw?.trim()
  if (!text) return null
  try {
    const jwk = JSON.parse(text) as JsonWebKey
    if (!jwk || jwk.kty !== 'RSA' || !jwk.d || !jwk.n || !jwk.e) return null
    // Reject obviously weak moduli (<2048 bit ≈ 256+ bytes base64url).
    if (typeof jwk.n === 'string' && jwk.n.length < 300) return null
    return jwk
  } catch {
    return null
  }
}

export function getTempOverseasPublicJwk(env: WorkerEnv): JsonWebKey | null {
  const privateJwk = parsePrivateJwk(env.HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK)
  if (!privateJwk?.n || !privateJwk.e) return null
  return {
    kty: 'RSA',
    n: privateJwk.n,
    e: privateJwk.e,
    alg: 'RSA-OAEP-256',
    ext: true,
    key_ops: ['encrypt'],
  }
}

export async function decryptTempOverseasBody(
  env: WorkerEnv,
  envelope: TempOverseasEncryptedBody,
): Promise<unknown> {
  assertTransportEnvelopeBounds(envelope)
  const privateJwk = parsePrivateJwk(env.HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK)
  if (!privateJwk) {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }

  try {
    const privateKey = await crypto.subtle.importKey(
      'jwk',
      { ...privateJwk, alg: 'RSA-OAEP-256', ext: true, key_ops: ['decrypt'] },
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['decrypt'],
    )
    const ekBytes = b64ToBytes(envelope.ek)
    const rawAes = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      privateKey,
      asBufferSource(ekBytes),
    )
    if (rawAes.byteLength !== EXPECTED_AES_KEY_BYTES) {
      throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
    }
    const aesKey = await crypto.subtle.importKey('raw', rawAes, { name: 'AES-GCM' }, false, [
      'decrypt',
    ])
    const iv = b64ToBytes(envelope.iv)
    const ct = b64ToBytes(envelope.ct)
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asBufferSource(iv) },
      aesKey,
      asBufferSource(ct),
    )
    const text = new TextDecoder().decode(plainBuf)
    return JSON.parse(text) as unknown
  } catch (error) {
    if (error instanceof TempOverseasHttpError) throw error
    throw new TempOverseasHttpError(400, '加密資料無效，請重新整理後再試')
  }
}
