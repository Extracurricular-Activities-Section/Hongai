import { Navigate, Outlet } from 'react-router-dom'

import { PageLoader } from '@/components/common/states'
import { useStudentAuth } from '@/features/auth/student/context'
import { TEMP_OVERSEAS_PUBLIC_PATH } from '@/features/temp-overseas/public-path'

export function StudentRouteGuard() {
  const { ready, isAuthenticated } = useStudentAuth()

  if (!ready) {
    return <PageLoader label="確認登入狀態…" />
  }

  if (!isAuthenticated) {
    return <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace />
  }

  return <Outlet />
}
