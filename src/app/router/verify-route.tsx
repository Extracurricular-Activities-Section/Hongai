import { type RouteObject } from 'react-router-dom'

import { PublicVerifyPage } from '@/pages/public/verify-page'

export const verifyRoute: RouteObject = {
  path: '/verify/:token',
  element: <PublicVerifyPage />,
}
