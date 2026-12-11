import { createBrowserRouter } from 'react-router-dom'

import {
  notFoundRoute,
  publicStudentRoutes,
  studentRoutes,
} from './public-route-tree'
import { verifyRoute } from './verify-route'

/** Student / public form shell — must not import admin route modules. */
export function createAppRouter(basename?: string) {
  return createBrowserRouter(
    [verifyRoute, publicStudentRoutes, studentRoutes, notFoundRoute],
    basename ? { basename } : undefined,
  )
}
