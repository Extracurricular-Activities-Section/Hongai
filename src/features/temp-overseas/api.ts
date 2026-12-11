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
  const closed: TempOverseasPublicConfig = {
    open: false,
    message: '無法確認表單開放狀態，請稍後再試。',
    closes_at: null,
    crypto: null,
  }
  try {
    const response = await fetch(`${apiBase()}/api/hk/temp/overseas/config`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    const body = (await response.json().catch(() => null)) as TempOverseasPublicConfig | null
    if (!response.ok || !body) return closed
    return {
      open: body.open === true,
      message:
        typeof body.message === 'string' && body.message.trim()
          ? body.message
          : body.open === true
            ? ''
            : '表單目前未開放填寫。',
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
    return closed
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
  turnstileToken?: string | null,
): Promise<TempOverseasSubmitResult> {
  // Keep Turnstile token outside ciphertext so Worker can verify before RSA decrypt.
  const { turnstile_token: _omit, ...safeInput } = input as TempOverseasInput & {
    turnstile_token?: string
  }
  void _omit
  const envelope = await encryptTempOverseasPayload(cryptoCfg, safeInput)
  if (turnstileToken) {
    envelope.turnstile_token = turnstileToken
  }

  let response: Response
  try {
    response = await fetch(`${apiBase()}/api/hk/temp/overseas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(envelope),
      cache: 'no-store',
    })
  } catch {
    throw new Error('網路連線失敗，請稍後再試')
  }

  const body = (await response.json().catch(() => null)) as unknown
  if (!response.ok) {
    if (response.status === 429) throw new Error('送出過於頻繁，請稍後再試')
    if (response.status === 409) {
      throw new Error(
        messageFromBody(body, '此學號已有有效申請。如需更正，請聯絡課指組職員作廢後再送出。'),
      )
    }
    throw new Error(messageFromBody(body, '送出失敗，請稍後再試'))
  }
  return body as TempOverseasSubmitResult
}
