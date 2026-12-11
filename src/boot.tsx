import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import type { AppSurface } from '@/app/router'

import App from './App'
import './index.css'

function resolveBasename(surface: AppSurface): string | undefined {
  const path = window.location.pathname
  if (surface === 'manage' && (path === '/manage' || path.startsWith('/manage/'))) {
    return '/manage'
  }
  if (surface === 'apply' && (path === '/apply' || path.startsWith('/apply/'))) {
    return '/apply'
  }
  return undefined
}

export async function bootApp(
  surface: AppSurface,
  loadRouter: (basename?: string) => Promise<ReturnType<
    typeof import('./app/router/apply-entry').createAppRouter
  >>,
) {
  const rootElement = document.getElementById('root')
  if (!rootElement) {
    throw new Error('Root element #root not found')
  }

  const router = await loadRouter(resolveBasename(surface))

  createRoot(rootElement).render(
    <StrictMode>
      <App router={router} />
    </StrictMode>,
  )
}
