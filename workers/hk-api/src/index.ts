/**
 * Hongai Cloudflare API Worker.
 *
 * Six-collection data-layer architecture:
 * Browser -> this Worker -> PocketBase data/files only.
 * No PocketBase Superuser in runtime.
 */

import { json, withCors, type WorkerEnv } from './lib/http'
import { proxyToPocketBase } from './lib/proxy'
import { handleStudentAuth } from './routes/auth-student'
import { handleStaffAuth } from './routes/auth-staff'
import { health } from './routes/health'
import { handleAcademicYear } from './routes/academic-year'
import { handleFundingSummary } from './routes/funding-summary'
import { handleRulesCompute } from './routes/rules-compute'
import { handlePolicyAdmin } from './routes/policy-admin'
import { handleFaq } from './routes/faq'
import { handleInternalJobs, onScheduled } from './routes/internal-jobs'
import { handleStudentPeriods } from './routes/student-periods'
import { handleAdminRead } from './routes/admin-read'
import { handleAdminPeriods } from './routes/admin-periods'
import { handleAdminForms } from './routes/admin-forms'
import { handleAdminApplications } from './routes/admin-applications'
import { handleAdminFollowUp } from './routes/admin-follow-up'
import { handleStudentFlow } from './routes/student-flow'
import { handleStudentInbox } from './routes/student-inbox'
import { handleAttachments } from './routes/attachments'
import { handleIdentityReset } from './routes/identity-reset'
import { handlePdf } from './routes/pdf'
import { handleAdminOrg } from './routes/admin-org'
import { handleAdminNotifications } from './routes/admin-notifications'
import { handleAdminOutreach } from './routes/admin-outreach'
import { handleAdminApplicationsCsv } from './routes/admin-applications-csv'
import { handleSignatures } from './routes/signatures'
import { handleTempOverseas } from './routes/temp-overseas'
import { handleAdminTempOverseas } from './routes/admin-temp-overseas'

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return withCors(env, request, new Response(null, { status: 204 }))
    }

    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    try {
      if (path === '/api/hk/health' && request.method === 'GET') {
        return withCors(env, request, health(request, env))
      }

      const academic = await handleAcademicYear(request, env, path)
      if (academic) return withCors(env, request, academic)

      const funding = await handleFundingSummary(request, env, path)
      if (funding) return withCors(env, request, funding)

      const rules = await handleRulesCompute(request, env, path)
      if (rules) return withCors(env, request, rules)

      const policy = await handlePolicyAdmin(request, env, path)
      if (policy) return withCors(env, request, policy)

      const faq = await handleFaq(request, env, path)
      if (faq) return withCors(env, request, faq)

      const jobs = await handleInternalJobs(request, env, path)
      if (jobs) return withCors(env, request, jobs)

      const staffAuth = await handleStaffAuth(request, env, path)
      if (staffAuth) return withCors(env, request, staffAuth)

      const studentAuth = await handleStudentAuth(request, env, path)
      if (studentAuth) return withCors(env, request, studentAuth)

      const studentPeriods = await handleStudentPeriods(request, env, path)
      if (studentPeriods) return withCors(env, request, studentPeriods)

      const identityReset = await handleIdentityReset(request, env, path)
      if (identityReset) return withCors(env, request, identityReset)

      const tempOverseas = await handleTempOverseas(request, env, path, ctx)
      if (tempOverseas) return withCors(env, request, tempOverseas)

      const adminTempOverseas = await handleAdminTempOverseas(request, env, path)
      if (adminTempOverseas) return withCors(env, request, adminTempOverseas)

      const pdf = await handlePdf(request, env, path)
      if (pdf) return withCors(env, request, pdf)

      const signatures = await handleSignatures(request, env, path)
      if (signatures) return withCors(env, request, signatures)

      const adminOrg = await handleAdminOrg(request, env, path)
      if (adminOrg) return withCors(env, request, adminOrg)

      const adminNotifications = await handleAdminNotifications(request, env, path)
      if (adminNotifications) return withCors(env, request, adminNotifications)

      const adminOutreach = await handleAdminOutreach(request, env, path)
      if (adminOutreach) return withCors(env, request, adminOutreach)

      const adminApplicationsCsv = await handleAdminApplicationsCsv(request, env, path)
      if (adminApplicationsCsv) return withCors(env, request, adminApplicationsCsv)

      const adminRead = await handleAdminRead(request, env, path)
      if (adminRead) return withCors(env, request, adminRead)

      const adminPeriods = await handleAdminPeriods(request, env, path)
      if (adminPeriods) return withCors(env, request, adminPeriods)

      const adminForms = await handleAdminForms(request, env, path)
      if (adminForms) return withCors(env, request, adminForms)

      const adminApplications = await handleAdminApplications(request, env, path)
      if (adminApplications) return withCors(env, request, adminApplications)

      const adminFollowUp = await handleAdminFollowUp(request, env, path)
      if (adminFollowUp) return withCors(env, request, adminFollowUp)

      const studentFlow = await handleStudentFlow(request, env, path)
      if (studentFlow) return withCors(env, request, studentFlow)

      const studentInbox = await handleStudentInbox(request, env, path)
      if (studentInbox) return withCors(env, request, studentInbox)

      const attachments = await handleAttachments(request, env, path)
      if (attachments) return withCors(env, request, attachments)

      if (path.startsWith('/api/files/')) {
        return withCors(
          env,
          request,
          json(
            { error: 'forbidden', message: '檔案僅能透過 /api/hk/attachments 下載' },
            { status: 403 },
          ),
        )
      }

      if (path.startsWith('/api/collections/') || path === '/api/realtime') {
        return withCors(env, request, await proxyToPocketBase(request, env))
      }

      if (path.startsWith('/api/hk/')) {
        return withCors(
          env,
          request,
          json(
            {
              error: 'not_migrated',
              message:
                'This /api/hk route must be implemented in Cloudflare Worker; PocketBase pb_hooks are not deployed.',
              path,
            },
            { status: 501 },
          ),
        )
      }

      return withCors(
        env,
        request,
        json({ error: 'not_found', message: 'Unknown route', path }, { status: 404 }),
      )
    } catch (err) {
      void err
      return withCors(
        env,
        request,
        json({ error: 'internal', message: '系統暫時無法完成操作，請稍後再試' }, { status: 500 }),
      )
    }
  },

  async scheduled(controller: ScheduledController, env: WorkerEnv, _ctx: ExecutionContext) {
    await onScheduled(controller, env)
  },
} satisfies ExportedHandler<WorkerEnv>
