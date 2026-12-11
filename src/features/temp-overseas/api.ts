import type { TempOverseasInput } from '@/lib/validation/temp-overseas'

import {
  encryptTempOverseasPayload,
  type TempOverseasCryptoConfig,
} from './crypto'

export type TempOverseasSubmitResult = {
  ok: boolean
  student_no: string
  submitted_at: string
  updated_at: string
}

export type TempOverseasPublicConfig = {
  open: boolean
  message: string
  closes_at: string | null
  crypto: TempOverseasCryptoConfig | null
}

function apiBase(): string {
  const base = import.meta.env.VITE_HK_API_BASE_URL?.trim()
  if (!base) {
    throw new Error('送出服務未設定，請稍後再試')
  }
  return base.replace(/\/+$/, '')
}

export async function fetchTempOverseasConfig(): Promise<TempOverseasPublicConfig> {
  try {
    const response = await fetch(`${apiBase()}/api/hk/temp/overseas/config`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
    const body = (await response.json().catch(() => null)) as TempOverseasPublicConfig | null
    if (!response.ok || !body) {
      return { open: true, message: '', closes_at: null, crypto: null }
    }
    return {
      open: body.open !== false,
      message: typeof body.message === 'string' ? body.message : '',
      closes_at: typeof body.closes_at === 'string' ? body.closes_at : null,
      crypto:
        body.crypto &&
        body.crypto.enc === 'v1' &&
        body.crypto.alg === 'RSA-OAEP-256+A256GCM' &&
        body.crypto.public_jwk
          ? body.crypto
          : null,
    }
  } catch {
    return { open: true, message: '', closes_at: null, crypto: null }
  }
}

function messageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

/** Public submit via Worker only — payload is hybrid-encrypted before leave the browser. */
export async function submitTempOverseas(
  input: TempOverseasInput,
  cryptoCfg: TempOverseasCryptoConfig,
): Promise<TempOverseasSubmitResult> {
  const envelope = await encryptTempOverseasPayload(cryptoCfg, input)

  let response: Response
  try {
    response = await fetch(`${apiBase()}/api/hk/temp/overseas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(envelope),
    })
  } catch {
    throw new Error('網路連線失敗，請稍後再試')
  }

  const body = (await response.json().catch(() => null)) as unknown
  if (!response.ok) {
    if (response.status === 429) throw new Error('送出過於頻繁，請稍後再試')
    throw new Error(messageFromBody(body, '送出失敗，請稍後再試'))
  }
  return body as TempOverseasSubmitResult
}
