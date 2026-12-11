import { Suspense, lazy } from 'react'
import { type RouteObject } from 'react-router-dom'

import { AdminLayout } from '@/components/layout/admin-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { BackofficeRouteGuard } from '@/features/auth/backoffice/guard'
import { STAFF_LOGIN_PATH } from '@/features/temp-overseas/public-path'
import { AdminApplicationDetailPage } from '@/pages/admin/application-detail-page'
import { AdminApplicationsPage } from '@/pages/admin/applications-page'
import { AdminDashboardPage } from '@/pages/admin/dashboard-page'
import { AdminCategoryPolicyPage } from '@/pages/admin/category-policy-page'
import { AdminDepartmentsPage } from '@/pages/admin/departments-page'
import { AdminDocumentsPage } from '@/pages/admin/documents-page'
import { AdminFaqPage } from '@/pages/admin/faq-page'
import { AdminFollowUpTemplatesPage } from '@/pages/admin/follow-up-templates-page'
import { AdminFormsPage } from '@/pages/admin/forms-page'
import { AdminFundingPage } from '@/pages/admin/funding-page'
import { AdminIdentityResetPage } from '@/pages/admin/identity-reset-page'
import { AdminNotificationTemplatesPage } from '@/pages/admin/notification-templates-page'
import { AdminNotificationsPage } from '@/pages/admin/notifications-page'
import { AdminOutreachPage } from '@/pages/admin/outreach-page'
import { AdminPeriodsPage } from '@/pages/admin/periods-page'
import { AdminStudentsPage } from '@/pages/admin/students-page'
import { AdminTempOverseasPage } from '@/pages/admin/temp-overseas-page'
import { AdminTaskDetailPage } from '@/pages/admin/task-detail-page'
import { AdminTasksPage } from '@/pages/admin/tasks-page'
import { AdminUsersPage } from '@/pages/admin/users-page'
import { AdminLoginPage } from '@/pages/public/admin-login-page'

const AdminFormBuilderPage = lazy(() =>
  import('@/pages/admin/form-builder-page').then((mod) => ({ default: mod.AdminFormBuilderPage })),
)

export const adminLoginRoute: RouteObject = {
  path: STAFF_LOGIN_PATH,
  element: <AdminLoginPage />,
}

export const adminRoutes: RouteObject = {
  path: '/admin',
  element: <BackofficeRouteGuard />,
  children: [
    {
      element: <AdminLayout />,
      children: [
        { index: true, element: <AdminDashboardPage /> },
        { path: 'applications', element: <AdminApplicationsPage /> },
        { path: 'applications/:applicationId', element: <AdminApplicationDetailPage /> },
        { path: 'tasks', element: <AdminTasksPage /> },
        { path: 'tasks/:taskId', element: <AdminTaskDetailPage /> },
        { path: 'follow-up-templates', element: <AdminFollowUpTemplatesPage /> },
        { path: 'notifications', element: <AdminNotificationsPage /> },
        { path: 'notifications/templates', element: <AdminNotificationTemplatesPage /> },
        { path: 'notifications/outreach', element: <AdminOutreachPage /> },
        { path: 'users', element: <AdminUsersPage /> },
        { path: 'departments', element: <AdminDepartmentsPage /> },
        { path: 'periods', element: <AdminPeriodsPage /> },
        { path: 'forms', element: <AdminFormsPage /> },
        {
          path: 'forms/:formId/builder',
          element: (
            <Suspense
              fallback={
                <div role="status" className="space-y-4">
                  <Skeleton className="h-10 w-64" />
                  <Skeleton className="h-[28rem] w-full" />
                  <span className="sr-only">載入 Form Builder…</span>
                </div>
              }
            >
              <AdminFormBuilderPage />
            </Suspense>
          ),
        },
        { path: 'documents', element: <AdminDocumentsPage /> },
        { path: 'students', element: <AdminStudentsPage /> },
        { path: 'identity-reset', element: <AdminIdentityResetPage /> },
        { path: 'temp-overseas', element: <AdminTempOverseasPage /> },
        { path: 'policy', element: <AdminCategoryPolicyPage /> },
        { path: 'funding', element: <AdminFundingPage /> },
        { path: 'faq', element: <AdminFaqPage /> },
      ],
    },
  ],
}
