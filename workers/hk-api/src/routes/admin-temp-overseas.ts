/**
 * Staff temporary overseas submissions list / void / CSV export.
 */

import { requireStaff } from '../lib/auth-staff'
import { createServicePb } from '../lib/pb'
import { toCsv } from '../lib/csv'
import { jsonNoStore, type WorkerEnv } from '../lib/http'
import { writeAudit } from '../lib/application-workflow'
import { decryptPayloadFromStorage } from '../lib/temp-overseas-at-rest'
import {
  exportDisplayHeaders,
  listColumns,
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

async function loadPayload(env: WorkerEnv, text: string): Promise<TempOverseasPayload> {
  return decryptPayloadFromStorage(env, text)
}

async function fullListItem(env: WorkerEnv, row: Row) {
  const item = toListItem({
    id: row.id,
    schema_version: row.schema_version,
    submitted_at: row.submitted_at,
    updated_at: row.updated_at,
    voided_at: row.voided_at,
    payload: await loadPayload(env, row.payload_json),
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
      const includeVoided = url.searchParams.get('include_voided') === '1'
      const result = includeVoided
        ? await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
             FROM temp_overseas_submissions
             ORDER BY updated_at DESC`,
          ).all<Row>()
        : await env.TEMP_OVERSEAS_DB.prepare(
            `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
             FROM temp_overseas_submissions
             WHERE voided_at IS NULL
             ORDER BY updated_at DESC`,
          ).all<Row>()

      const items = await Promise.all((result.results || []).map((row) => fullListItem(env, row)))
      return jsonNoStore({ columns: listColumns(), items })
    }

    const voidMatch = path.match(/^\/api\/hk\/admin\/temp\/overseas\/([^/]+)\/void$/)
    if (voidMatch && request.method === 'POST') {
      const id = decodeURIComponent(voidMatch[1])
      let body: { voided?: boolean }
      try {
        body = (await request.json()) as { voided?: boolean }
      } catch {
        return jsonNoStore({ error: 'bad_request', message: '請求格式錯誤' }, { status: 400 })
      }
      const voided = Boolean(body.voided)
      const now = new Date().toISOString()
      if (voided) {
        await env.TEMP_OVERSEAS_DB.prepare(
          `UPDATE temp_overseas_submissions
           SET voided_at = ?, voided_by_staff_id = ?
           WHERE id = ?`,
        )
          .bind(now, staff.id, id)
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
        await env.TEMP_OVERSEAS_DB.prepare(
          `UPDATE temp_overseas_submissions
           SET voided_at = NULL, voided_by_staff_id = NULL
           WHERE id = ?`,
        )
          .bind(id)
          .run()
      }

      try {
        const pb = await createServicePb(env)
        await writeAudit(pb, {
          actorStaff: staff.id,
          action: voided ? 'temp_overseas.void' : 'temp_overseas.unvoid',
          targetId: id,
          payload: { voided },
        })
      } catch {
        // Audit is best-effort; D1 write already succeeded.
      }

      return jsonNoStore({ ok: true, id, voided })
    }

    if (path === '/api/hk/admin/temp/overseas/export.csv' && request.method === 'GET') {
      const result = await env.TEMP_OVERSEAS_DB.prepare(
        `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
         FROM temp_overseas_submissions
         WHERE voided_at IS NULL
         ORDER BY updated_at DESC`,
      ).all<Row>()

      const rows = []
      for (const row of result.results || []) {
        rows.push(
          toExportDisplayRow({
            id: row.id,
            schema_version: row.schema_version,
            submitted_at: row.submitted_at,
            updated_at: row.updated_at,
            payload: await loadPayload(env, row.payload_json),
          }),
        )
      }

      try {
        const pb = await createServicePb(env)
        await writeAudit(pb, {
          actorStaff: staff.id,
          action: 'temp_overseas.export_csv',
          targetId: 'export',
          payload: { count: rows.length },
        })
      } catch {
        // best-effort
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
