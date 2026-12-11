import { useEffect, useId, useRef } from 'react'

declare global {
  interface Window {
    turnstile?: {
      render: (
        element: string | HTMLElement,
        options: {
          sitekey: string
          action?: string
          callback?: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
          theme?: 'light' | 'dark' | 'auto'
          size?: 'normal' | 'compact' | 'flexible'
        },
      ) => string
      reset: (widgetId?: string) => void
      remove: (widgetId?: string) => void
    }
    onTurnstileApiLoad?: () => void
  }
}

const SCRIPT_ID = 'cf-turnstile-api'
let scriptPromise: Promise<void> | null = null

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('Turnstile 腳本載入失敗')))
      return
    }
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Turnstile 腳本載入失敗'))
    document.head.appendChild(script)
  })
  return scriptPromise
}

export function TurnstileWidget({
  siteKey,
  onToken,
  onStatus,
}: {
  siteKey: string
  onToken: (token: string | null) => void
  /** loading | ready | error — 供表單顯示校園網／重試提示 */
  onStatus?: (status: 'loading' | 'ready' | 'error') => void
}) {
  const hostId = useId().replace(/:/g, '')
  const widgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    onStatus?.('loading')

    async function mount() {
      try {
        await loadTurnstileScript()
        if (cancelled || !window.turnstile) return
        const el = document.getElementById(hostId)
        if (!el) return
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current)
          widgetIdRef.current = null
        }
        widgetIdRef.current = window.turnstile.render(el, {
          sitekey: siteKey,
          action: 'temp-overseas-submit',
          size: 'flexible',
          callback: (token) => {
            onStatus?.('ready')
            onToken(token)
          },
          'expired-callback': () => {
            onToken(null)
            onStatus?.('ready')
          },
          'error-callback': () => {
            onStatus?.('error')
            onToken(null)
          },
          theme: 'light',
        })
        // Widget mounted; token may arrive later (managed / interactive on Android).
        if (!cancelled) onStatus?.('ready')
      } catch {
        scriptPromise = null
        if (!cancelled) {
          onStatus?.('error')
          onToken(null)
        }
      }
    }

    void mount()
    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [hostId, onStatus, onToken, siteKey])

  return <div id={hostId} className="min-h-[65px]" />
}
