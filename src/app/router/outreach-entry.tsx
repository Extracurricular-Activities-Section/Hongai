import type { ReactNode } from 'react'
import { Navigate, createBrowserRouter } from 'react-router-dom'

import { TEMP_OVERSEAS_PUBLIC_PATH } from '@/features/temp-overseas/form-path'
import { TempOverseasPage } from '@/pages/public/temp-overseas-page'

/**
 * Minimal public shell for hkhi.pages.dev root form.
 * Intentionally excludes student portal, staff login, and admin route modules
 * so F12 Sources on the outreach page cannot list those APIs.
 */
function OutreachShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground print:block print:min-h-0 print:h-auto print:bg-white">
      <header className="border-b border-border bg-ink print:hidden">
        <div className="mx-auto flex w-full max-w-3xl items-center px-4 py-4 sm:px-6">
          <p className="text-sm font-semibold text-ink-foreground">弘愛築夢申請系統</p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10 sm:px-6 sm:py-14 print:max-w-none print:flex-none print:bg-white print:px-0 print:py-0">
        {children}
      </main>
    </div>
  )
}

export function createAppRouter(basename?: string) {
  return createBrowserRouter(
    [
      {
        path: TEMP_OVERSEAS_PUBLIC_PATH,
        element: (
          <OutreachShell>
            <TempOverseasPage />
          </OutreachShell>
        ),
      },
      { path: '/temp/overseas', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '/hk/hi/:token', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '/login', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '/admin/login', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '/manage', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '/manage/*', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
      { path: '*', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
    ],
    basename ? { basename } : undefined,
  )
}
