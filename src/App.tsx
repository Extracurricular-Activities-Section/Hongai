import { RouterProvider, type RouterProviderProps } from 'react-router-dom'

import { AppProviders } from '@/app/providers/app-providers'
import { AppErrorBoundary } from '@/components/error-boundary'

export default function App({ router }: { router: RouterProviderProps['router'] }) {
  return (
    <AppErrorBoundary>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </AppErrorBoundary>
  )
}
