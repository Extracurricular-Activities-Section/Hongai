/**
 * PocketBase access from Cloudflare Workers.
 * Runtime MUST use hk_staff_users with role="service" — never Superuser.
 */

const HK_PREFIX = 'hk_'
const HK_ALLOWED_COLLECTIONS = new Set([
  'hk_students',
  'hk_staff_users',
  'hk_forms',
  'hk_applications',
  'hk_settings',
  'hk_events',
])

export type WorkerEnv = {
  HK_POCKETBASE_URL: string
  HK_STUDENT_APP_URL: string
  HK_MANAGE_APP_URL: string
  /** Comma-separated extra CORS origins (e.g. local dev). */
  HK_EXTRA_ORIGINS?: string
  HK_PB_SERVICE_EMAIL?: string
  HK_PB_SERVICE_PASSWORD?: string
  HK_SCHEDULER_SECRET?: string
  /** HMAC pepper for student identity_hash (wrangler secret / .dev.vars only). */
  HK_IDENTITY_PEPPER?: string
  /** PDF render Worker / Container base URL (e.g. https://hk-pdf….workers.dev). */
  HK_PDF_SERVICE_URL?: string
  /** Shared secret for X-HK-PDF-SECRET when calling /render. */
  HK_PDF_SERVICE_SECRET?: string
  /** Public site origin for QR verify links; defaults to HK_STUDENT_APP_URL. */
  HK_VERIFY_BASE_URL?: string
  /** Temporary overseas form submissions (no PocketBase account writes). */
  TEMP_OVERSEAS_DB: D1Database
  /** Cloudflare Turnstile site key (optional; pair with secret). */
  HK_TURNSTILE_SITE_KEY?: string
  /** Cloudflare Turnstile secret (wrangler secret / .dev.vars). */
  HK_TURNSTILE_SECRET_KEY?: string
  /** Optional ISO datetime — reject submits before this instant. */
  HK_TEMP_OVERSEAS_OPENS_AT?: string
  /** Optional ISO datetime — reject submits after this instant. */
  HK_TEMP_OVERSEAS_CLOSES_AT?: string
  /** RSA-OAEP private JWK JSON (wrangler secret) for encrypted public submits. */
  HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK?: string
  /** AES-256-GCM key (base64 32 bytes) for D1 payload_json at rest. */
  HK_TEMP_OVERSEAS_DATA_KEY?: string
  /** Optional JSON map of kid → base64(32) for historical key decryption after rotation. */
  HK_TEMP_OVERSEAS_DATA_KEYRING?: string
  /** Comma-separated Turnstile hostnames (defaults from HK_STUDENT_APP_URL). */
  HK_TURNSTILE_EXPECTED_HOSTNAMES?: string
  /** Mail provider: `resend` | `disabled` | `development` | … */
  HK_MAIL_PROVIDER?: string
  /** Verified From address for Resend (e.g. noreply@your-domain). */
  HK_MAIL_FROM_EMAIL?: string
  /** From display name. */
  HK_MAIL_FROM_NAME?: string
  /** Resend API key (wrangler secret / .dev.vars only). */
  RESEND_API_KEY?: string
  /** Comma-separated staff notify emails for temp overseas submits. */
  HK_TEMP_OVERSEAS_NOTIFY_EMAIL?: string
}

/** Refuse any collection that is not under the hk_ namespace. */
export function assertHkCollection(name: string): string {
  if (typeof name !== 'string' || !name.startsWith(HK_PREFIX)) {
    throw new Error(`Refusing non-hk_ collection: ${name}`)
  }
  // Defense in depth: never touch shared host collections even by typo.
  const forbidden = new Set(['students', 'users', 'teachers', '_superusers', 'superusers'])
  if (forbidden.has(name) || forbidden.has(name.replace(HK_PREFIX, ''))) {
    throw new Error(`Refusing forbidden collection: ${name}`)
  }
  if (!HK_ALLOWED_COLLECTIONS.has(name)) {
    throw new Error(`Refusing non-active Hongai collection: ${name}`)
  }
  return name
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(data), { ...init, headers })
}

/** JSON responses that must not be cached (PII / admin / submit results). */
export function jsonNoStore(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  headers.set('Pragma', 'no-cache')
  return new Response(JSON.stringify(data), { ...init, headers })
}

function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/$/, '')
}

/** Allow exact configured origins, plus Cloudflare Pages preview hosts for the same project. */
function isAllowedCorsOrigin(origin: string, env: WorkerEnv): boolean {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false

  const configured = [env.HK_STUDENT_APP_URL, env.HK_MANAGE_APP_URL, ...(env.HK_EXTRA_ORIGINS || '').split(',')]
    .map(normalizeOrigin)
    .filter(Boolean)
  if (configured.includes(normalized)) return true

  try {
    const host = new URL(normalized).hostname.toLowerCase()
    for (const base of configured) {
      let baseHost = ''
      try {
        baseHost = new URL(base).hostname.toLowerCase()
      } catch {
        continue
      }
      // Production: hkhi.pages.dev
      // Preview:   <hash>.hkhi.pages.dev
      if (baseHost.endsWith('.pages.dev') && host.endsWith(`.${baseHost}`)) {
        return true
      }
    }
  } catch {
    return false
  }
  return false
}

export function corsHeaders(env: WorkerEnv, request: Request): Headers {
  const origin = request.headers.get('Origin') || ''
  const headers = new Headers()
  if (origin && isAllowedCorsOrigin(origin, env)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Vary', 'Origin')
    headers.set('Access-Control-Allow-Credentials', 'true')
    headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-HK-Scheduler-Secret',
    )
    headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    headers.set('Access-Control-Expose-Headers', 'Content-Disposition')
  }
  return headers
}

export function withCors(env: WorkerEnv, request: Request, response: Response): Response {
  const headers = new Headers(response.headers)
  corsHeaders(env, request).forEach((value, key) => headers.set(key, value))
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
