import { RouterProvider } from 'react-router-dom'

import { AppProviders } from '@/app/providers/app-providers'
import { createAppRouter, type AppSurface } from '@/app/router'
import { AppErrorBoundary } from '@/components/error-boundary'

function resolveSurface(): AppSurface {
  const value = document.documentElement.dataset.surface
  if (value === 'apply' || value === 'manage' || value === 'all') {
    return value
  }
  return 'all'
}

/**
 * Cloudflare Pages pretty-URLs serve manage.html at `/manage` (and apply.html at
 * `/apply`). React Router must use that segment as basename or every route 404s.
 */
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

const surface = resolveSurface()
const router = createAppRouter(surface, resolveBasename(surface))

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </AppErrorBoundary>
  )
}
