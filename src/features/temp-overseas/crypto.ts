const ENC_V1 = 'v1'

export type TempOverseasCryptoConfig = {
  enc: typeof ENC_V1
  alg: 'RSA-OAEP-256+A256GCM'
  public_jwk: JsonWebKey
}

export type TempOverseasEncryptedBody = {
  enc: typeof ENC_V1
  ek: string
  iv: string
  ct: string
  /** Verified before RSA decrypt on the Worker (outside ciphertext). */
  turnstile_token?: string
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

function asBufferSource(bytes: Uint8Array): ArrayBuffer {
  // Copy into a fresh ArrayBuffer — some Android WebViews reject views/slices.
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

/** Hybrid encrypt JSON payload for Worker decrypt (RSA-OAEP + AES-GCM). */
export async function encryptTempOverseasPayload(
  cryptoCfg: TempOverseasCryptoConfig,
  payload: unknown,
): Promise<TempOverseasEncryptedBody> {
  if (cryptoCfg.enc !== ENC_V1 || cryptoCfg.alg !== 'RSA-OAEP-256+A256GCM') {
    throw new Error('不支援的加密設定，請重新整理頁面')
  }
  if (!globalThis.crypto?.subtle) {
    throw new Error('此瀏覽器不支援加密送出，請改用 Chrome 或 Safari 開啟本頁')
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    cryptoCfg.public_jwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  )

  const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
  ])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plain)
  const rawAes = new Uint8Array(await crypto.subtle.exportKey('raw', aesKey))
  const ekBuf = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, asBufferSource(rawAes))

  return {
    enc: ENC_V1,
    ek: bytesToB64(new Uint8Array(ekBuf)),
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ctBuf)),
  }
}
