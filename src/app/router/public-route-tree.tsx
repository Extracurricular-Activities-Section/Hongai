import { Navigate, type RouteObject } from 'react-router-dom'

import { PublicLayout } from '@/components/layout/public-layout'
import { StudentLayout } from '@/components/layout/student-layout'
import { StudentRouteGuard } from '@/features/auth/student/guard'
import {
  STUDENT_LOGIN_PATH,
  TEMP_OVERSEAS_PUBLIC_PATH,
} from '@/features/temp-overseas/public-path'
import { PublicFaqPage } from '@/pages/public/faq-page'
import { HelpPage } from '@/pages/public/help-page'
import { NotFoundPage } from '@/pages/public/not-found-page'
import { RegisterPage } from '@/pages/public/register-page'
import { StudentLoginPage } from '@/pages/public/student-login-page'
import { TempOverseasPage } from '@/pages/public/temp-overseas-page'
import { StudentApplicationPrintPage } from '@/pages/student/application-print-page'
import { StudentCategoryFormPage } from '@/pages/student/category-form-page'
import { StudentCurrentConfirmPage } from '@/pages/student/current-confirm-page'
import { StudentCurrentPage } from '@/pages/student/current-page'
import { StudentHistoryDetailPage } from '@/pages/student/history-detail-page'
import { StudentHistoryFormPage } from '@/pages/student/history-form-page'
import { StudentHistoryPage } from '@/pages/student/history-page'
import { StudentHomePage } from '@/pages/student/home-page'
import { StudentNotificationSettingsPage } from '@/pages/student/notification-settings-page'
import { StudentNotificationsPage } from '@/pages/student/notifications-page'
import { StudentProfilePage } from '@/pages/student/profile-page'
import { StudentTaskDetailPage } from '@/pages/student/task-detail-page'
import { StudentTasksPage } from '@/pages/student/tasks-page'

export const publicStudentRoutes: RouteObject = {
  element: <PublicLayout />,
  children: [
    { path: TEMP_OVERSEAS_PUBLIC_PATH, element: <TempOverseasPage /> },
    { path: STUDENT_LOGIN_PATH, element: <StudentLoginPage /> },
    { path: '/register', element: <RegisterPage /> },
    { path: '/help', element: <HelpPage /> },
    { path: '/faq', element: <PublicFaqPage /> },
    { path: '/temp/overseas', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
    { path: '/hk/hi/:token', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
    { path: '/login', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
    { path: '/admin/login', element: <Navigate to={TEMP_OVERSEAS_PUBLIC_PATH} replace /> },
  ],
}

export const studentRoutes: RouteObject = {
  path: '/student',
  element: <StudentRouteGuard />,
  children: [
    {
      element: <StudentLayout />,
      children: [
        { index: true, element: <StudentHomePage /> },
        { path: 'profile', element: <StudentProfilePage /> },
        { path: 'current', element: <StudentCurrentPage /> },
        { path: 'current/confirm', element: <StudentCurrentConfirmPage /> },
        {
          path: 'current/category/:categoryCode',
          element: <StudentCategoryFormPage />,
        },
        { path: 'tasks', element: <StudentTasksPage /> },
        { path: 'tasks/:taskId', element: <StudentTaskDetailPage /> },
        { path: 'notifications', element: <StudentNotificationsPage /> },
        { path: 'settings/notifications', element: <StudentNotificationSettingsPage /> },
        { path: 'history', element: <StudentHistoryPage /> },
        { path: 'history/:periodId', element: <StudentHistoryDetailPage /> },
        {
          path: 'history/:periodId/category/:categoryCode',
          element: <StudentHistoryFormPage />,
        },
      ],
    },
    {
      path: 'current/category/:categoryCode/print',
      element: <StudentApplicationPrintPage />,
    },
  ],
}

export const notFoundRoute: RouteObject = { path: '*', element: <NotFoundPage /> }
