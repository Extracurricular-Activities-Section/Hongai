import { NavLink, Outlet, useLocation } from 'react-router-dom'

import { STUDENT_LOGIN_PATH, TEMP_OVERSEAS_PUBLIC_PATH } from '@/features/temp-overseas/public-path'
import { cn } from '@/lib/utils'

const publicLinks = [
  { to: STUDENT_LOGIN_PATH, label: '學生登入' },
  { to: '/register', label: '首次註冊' },
  { to: '/help', label: '登入協助' },
]

/** 臨時公開表單：無側欄、無登入導覽，僅上方品牌列 */
function isTempPublicFormPath(pathname: string): boolean {
  return (
    pathname === TEMP_OVERSEAS_PUBLIC_PATH ||
    pathname.startsWith('/temp/') ||
    pathname.startsWith('/hk/hi/')
  )
}

function BrandMark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="inline-flex size-9 items-center justify-center rounded-md bg-accent text-sm font-bold text-accent-foreground"
      >
        弘
      </span>
      <div>
        <p className="text-sm font-semibold text-ink-foreground">弘愛築夢申請系統</p>
        {subtitle ? <p className="text-[0.6875rem] text-ink-subtle">{subtitle}</p> : null}
      </div>
    </div>
  )
}

/**
 * Split shell: an ink brand column that carries the institutional voice, and a
 * light column that holds whatever form the route needs. Collapses to a
 * compact header on small screens.
 *
 * Temporary public forms (`/temp/*`) use a centered single-column shell with
 * only a top brand bar — no sidebar, no login nav.
 */
export function PublicLayout() {
  const { pathname } = useLocation()
  const isTempForm = isTempPublicFormPath(pathname)

  if (isTempForm) {
    return (
      <div className="min-h-screen bg-background text-foreground print:block print:min-h-0 print:h-auto">
        <header className="border-b border-border bg-ink print:hidden">
          <div className="mx-auto flex w-full max-w-3xl items-center px-4 py-4 sm:px-6">
            <p className="text-sm font-semibold text-ink-foreground">弘愛築夢申請系統</p>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10 sm:px-6 sm:py-14 print:max-w-none print:flex-none print:px-0 print:py-0">
          <Outlet />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,26rem)_1fr] print:block">
      <aside className="on-ink relative flex flex-col justify-between bg-ink px-6 py-8 lg:px-10 lg:py-12 print:hidden">
        <BrandMark subtitle="學生申請入口" />

        <div className="hidden lg:block">
          <p className="text-display font-semibold text-ink-foreground">
            一次申請，
            <br />
            全程追蹤。
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-subtle">
            線上填寫申請表、上傳證明文件、追蹤審核進度與後續任務，
            所有紀錄集中在同一個地方。
          </p>
        </div>

        <p className="hidden text-[0.6875rem] text-ink-subtle lg:block">
          若無法登入或資料有誤，請洽學務處承辦人員。
        </p>
      </aside>

      <div className="flex min-h-full flex-col">
        <header className="border-b border-border print:hidden">
          <nav
            aria-label="公開導覽"
            className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-1 px-4 py-3 sm:px-6"
          >
            {publicLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === STUDENT_LOGIN_PATH}
                className={({ isActive }) =>
                  cn(
                    'rounded-pill px-3.5 py-2 text-sm transition-colors',
                    isActive
                      ? 'bg-ink font-medium text-ink-foreground'
                      : 'text-subtle hover:bg-surface-muted hover:text-foreground',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14 print:max-w-none print:px-0 print:py-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
