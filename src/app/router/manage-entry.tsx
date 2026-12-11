import { Navigate, createBrowserRouter } from 'react-router-dom'

import { STAFF_LOGIN_PATH } from '@/features/temp-overseas/public-path'

import { adminLoginRoute, adminRoutes } from './admin-route-tree'
import { verifyRoute } from './verify-route'

/** Staff shell — admin APIs live only in this entry graph. */
export function createAppRouter(basename?: string) {
  return createBrowserRouter(
    [
      verifyRoute,
      adminLoginRoute,
      adminRoutes,
      { path: '*', element: <Navigate to={STAFF_LOGIN_PATH} replace /> },
    ],
    basename ? { basename } : undefined,
  )
}
