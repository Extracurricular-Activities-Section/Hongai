import { Navigate, Outlet } from 'react-router-dom'

import { PageLoader } from '@/components/common/states'
import { useBackofficeAuth } from '@/features/auth/backoffice/context'
import { TEMP_OVERSEAS_PUBLIC_PATH } from '@/features/temp-overseas/public-path'

export function BackofficeRouteGuard() {
  const { ready, isAuthenticated } = useBackofficeAuth()

  if (!ready) {
    return <PageLoader label="確認登入狀態…" />
  }

  // Unauthenticated /admin/* goes to the public form — do not reveal staff login URL.
  if (!isAuthenticated) {
    return <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace />
  }

  return <Outlet />
}
