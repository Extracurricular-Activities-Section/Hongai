/**
 * Staff temporary overseas submissions list / void / CSV export.
 */

import { requireStaff, type StaffAuthContext } from '../lib/auth-staff'
import { createServicePb } from '../lib/pb'
import { toCsv } from '../lib/csv'
import { jsonNoStore, type WorkerEnv } from '../lib/http'
import { writeAudit } from '../lib/application-workflow'
import { decryptPayloadFromStorage } from '../lib/temp-overseas-at-rest'
import {
  exportDisplayHeaders,
  listColumns,
  requireStrictBoolean,
  TempOverseasHttpError,
  toExportDisplayRow,
  toListItem,
  type TempOverseasPayload,
} from '../lib/temp-overseas'

type Row = {
  id: string
  student_no: string
  payload_json: string
  schema_version: string
  submitted_at: string
  updated_at: string
  voided_at: string | null
  voided_by_staff_id: string | null
}

type TempOverseasAction = 'view' | 'export' | 'modify'

const LIST_PAGE_DEFAULT = 50
const LIST_PAGE_MAX = 100
const EXPORT_CHUNK = 100
const EXPORT_HARD_CAP = 5_000

function staffMayTempOverseas(staff: StaffAuthContext, action: TempOverseasAction): boolean {
  if (staff.is_admin) return true
  const perms = staff.permissions_json
  const module =
    perms && typeof perms === 'object' && !Array.isArray(perms)
      ? (perms as Record<string, unknown>).temp_overseas
      : null
  if (module && typeof module === 'object' && !Array.isArray(module)) {
    const flags = module as Record<string, unknown>
    if (action === 'view') {
      return flags.view === true || flags.export === true || flags.modify === true
    }
    return flags[action] === true
  }
  // Backward compatible: any active staff may operate until module flags are rolled out.
  return staff.is_staff
}

function forbid(): Response {
  return jsonNoStore({ error: 'forbidden', message: '無權限存取臨時海外申請' }, { status: 403 })
}

async function loadPayload(env: WorkerEnv, row: Row): Promise<TempOverseasPayload> {
  return decryptPayloadFromStorage(env, row.payload_json, row.id)
}

async function fullListItem(env: WorkerEnv, row: Row) {
  const item = toListItem({
    id: row.id,
    schema_version: row.schema_version,
    submitted_at: row.submitted_at,
    updated_at: row.updated_at,
    voided_at: row.voided_at,
    payload: await loadPayload(env, row),
  })
  return {
    ...item.cells,
    id: item.id,
    voided_at: item.voided_at,
  }
}

function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
    },
  })
}

function parsePage(url: URL): { limit: number; offset: number } {
  const limitRaw = Number(url.searchParams.get('limit') || LIST_PAGE_DEFAULT)
  const offsetRaw = Number(url.searchParams.get('offset') || 0)
  const limit = Number.isFinite(limitRaw)
    ? Math.min(LIST_PAGE_MAX, Math.max(1, Math.floor(limitRaw)))
    : LIST_PAGE_DEFAULT
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0
  return { limit, offset }
}

export async function handleAdminTempOverseas(
  request: Request,
  env: WorkerEnv,
  path: string,
): Promise<Response | null> {
  if (!path.startsWith('/api/hk/admin/temp/overseas')) return null
  if (!env.TEMP_OVERSEAS_DB) {
    return jsonNoStore({ error: 'misconfigured', message: '臨時表單服務未設定' }, { status: 500 })
  }

  const staff = await requireStaff(request, env)
  if (staff instanceof Response) {
    const headers = new Headers(staff.headers)
    headers.set('Cache-Control', 'no-store')
    return new Response(staff.body, { status: staff.status, headers })
  }

  const url = new URL(request.url)

  try {
    if (path === '/api/hk/admin/temp/overseas' && request.method === 'GET') {
      if (!staffMayTempOverseas(staff, 'view')) return forbid()

      const includeVoided = url.searchParams.get('include_voided') === '1'
      const { limit, offset } = parsePage(url)

      const countRow = includeVoided
        ? await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT COUNT(*) AS n FROM temp_overseas_submissions`,
          ).first<{ n: number }>()
        : await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT COUNT(*) AS n FROM temp_overseas_submissions WHERE voided_at IS NULL`,
          ).first<{ n: number }>()

      const result = includeVoided
        ? await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
             FROM temp_overseas_submissions
             ORDER BY updated_at DESC
             LIMIT ? OFFSET ?`,
          )
            .bind(limit, offset)
            .all<Row>()
        : await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
             FROM temp_overseas_submissions
             WHERE voided_at IS NULL
             ORDER BY updated_at DESC
             LIMIT ? OFFSET ?`,
          )
            .bind(limit, offset)
            .all<Row>()

      const items = await Promise.all((result.results || []).map((row) => fullListItem(env, row)))
      return jsonNoStore({
        columns: listColumns(),
        items,
        page: { limit, offset, total: Number(countRow?.n || 0) },
      })
    }

    const voidMatch = path.match(/^\/api\/hk\/admin\/temp\/overseas\/([^/]+)\/void$/)
    if (voidMatch && request.method === 'POST') {
      if (!staffMayTempOverseas(staff, 'modify')) return forbid()

      const id = decodeURIComponent(voidMatch[1])
      if (!id || id.length > 64) {
        return jsonNoStore({ error: 'bad_request', message: '請求格式錯誤' }, { status: 400 })
      }
      let body: unknown
      try {
        body = await request.json()
      } catch {
        return jsonNoStore({ error: 'bad_request', message: '請求格式錯誤' }, { status: 400 })
      }
      const voided = requireStrictBoolean(
        body && typeof body === 'object' ? (body as { voided?: unknown }).voided : undefined,
        'voided',
      )
      const now = new Date().toISOString()
      if (voided) {
        const existing = await env.TEMP_OVERSEAS_DB.prepare(
          `SELECT id FROM temp_overseas_submissions WHERE id = ?`,
        )
          .bind(id)
          .first<{ id: string }>()
        if (!existing) {
          return jsonNoStore({ error: 'not_found', message: '找不到申請' }, { status: 404 })
        }
        await env.TEMP_OVERSEAS_DB.prepare(
          `UPDATE temp_overseas_submissions
           SET voided_at = ?, voided_by_staff_id = ?, updated_at = ?
           WHERE id = ?`,
        )
          .bind(now, staff.id, now, id)
          .run()
      } else {
        const target = await env.TEMP_OVERSEAS_DB.prepare(
          `SELECT id, student_no FROM temp_overseas_submissions WHERE id = ?`,
        )
          .bind(id)
          .first<{ id: string; student_no: string }>()
        if (!target) {
          return jsonNoStore({ error: 'not_found', message: '找不到申請' }, { status: 404 })
        }
        const otherActive = await env.TEMP_OVERSEAS_DB.prepare(
          `SELECT id FROM temp_overseas_submissions
           WHERE student_no = ? AND voided_at IS NULL AND id != ?
           LIMIT 1`,
        )
          .bind(target.student_no, id)
          .first<{ id: string }>()
        if (otherActive?.id) {
          return jsonNoStore(
            {
              error: 'conflict',
              message: '此學號已有其他有效申請，請先作廢後再還原。',
            },
            { status: 409 },
          )
        }
        try {
          await env.TEMP_OVERSEAS_DB.prepare(
            `UPDATE temp_overseas_submissions
             SET voided_at = NULL, voided_by_staff_id = NULL, updated_at = ?
             WHERE id = ?`,
          )
            .bind(now, id)
            .run()
        } catch (restoreError) {
          const message = restoreError instanceof Error ? restoreError.message : ''
          if (/UNIQUE|constraint/i.test(message)) {
            return jsonNoStore(
              {
                error: 'conflict',
                message: '此學號已有其他有效申請，請先作廢後再還原。',
              },
              { status: 409 },
            )
          }
          throw restoreError
        }
      }

      try {
        const pb = await createServicePb(env)
        await writeAudit(pb, {
          actorStaff: staff.id,
          action: voided ? 'temp_overseas.void' : 'temp_overseas.unvoid',
          targetId: id,
          payload: { voided, outcome: 'ok' },
        })
      } catch (auditError) {
        console.error(
          '[admin-temp-overseas] audit failed',
          auditError instanceof Error ? auditError.name : 'unknown',
        )
      }

      return jsonNoStore({ ok: true, id, voided })
    }

    if (path === '/api/hk/admin/temp/overseas/export.csv' && request.method === 'GET') {
      if (!staffMayTempOverseas(staff, 'export')) return forbid()

      const rows: string[][] = []
      let offset = 0
      let truncated = false
      for (;;) {
        if (rows.length >= EXPORT_HARD_CAP) {
          truncated = true
          break
        }
        const chunk = await env.TEMP_OVERSEAS_DB.prepare(
          `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
           FROM temp_overseas_submissions
           WHERE voided_at IS NULL
           ORDER BY updated_at DESC
           LIMIT ? OFFSET ?`,
        )
          .bind(EXPORT_CHUNK, offset)
          .all<Row>()
        const batch = chunk.results || []
        if (batch.length === 0) break
        for (const row of batch) {
          if (rows.length >= EXPORT_HARD_CAP) {
            truncated = true
            break
          }
          rows.push(
            toExportDisplayRow({
              id: row.id,
              schema_version: row.schema_version,
              submitted_at: row.submitted_at,
              updated_at: row.updated_at,
              payload: await loadPayload(env, row),
            }),
          )
        }
        offset += batch.length
        if (batch.length < EXPORT_CHUNK) break
      }

      try {
        const pb = await createServicePb(env)
        await writeAudit(pb, {
          actorStaff: staff.id,
          action: 'temp_overseas.export_csv',
          targetId: 'export',
          payload: { count: rows.length, truncated, outcome: 'ok' },
        })
      } catch (auditError) {
        console.error(
          '[admin-temp-overseas] audit failed',
          auditError instanceof Error ? auditError.name : 'unknown',
        )
      }

      const stamp = new Date().toISOString().slice(0, 10)
      return csvResponse(toCsv(exportDisplayHeaders(), rows), `temp-overseas-${stamp}.csv`)
    }

    return jsonNoStore({ error: 'not_found', message: '找不到資源' }, { status: 404 })
  } catch (error) {
    if (error instanceof TempOverseasHttpError) {
      return jsonNoStore({ error: 'bad_request', message: error.message }, { status: error.status })
    }
    console.error('[admin-temp-overseas] failed', error instanceof Error ? error.name : 'unknown')
    return jsonNoStore({ error: 'server_error', message: '操作失敗，請稍後再試' }, { status: 500 })
  }
}
