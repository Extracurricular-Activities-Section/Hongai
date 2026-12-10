/**
 * Staff temporary overseas submissions list / void / CSV export.
 */

import { requireStaff } from '../lib/auth-staff'
import { createServicePb } from '../lib/pb'
import { toCsv } from '../lib/csv'
import { json, type WorkerEnv } from '../lib/http'
import { writeAudit } from '../lib/application-workflow'
import {
  exportDisplayHeaders,
  listColumns,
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

function parsePayload(text: string): TempOverseasPayload {
  return JSON.parse(text) as TempOverseasPayload
}

function fullListItem(row: Row) {
  const item = toListItem({
    id: row.id,
    schema_version: row.schema_version,
    submitted_at: row.submitted_at,
    updated_at: row.updated_at,
    voided_at: row.voided_at,
    payload: parsePayload(row.payload_json),
  })
  // Flatten for SurveyCake-style wide table clients.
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
    return json({ error: 'misconfigured', message: '臨時表單服務未設定' }, { status: 500 })
  }

  const staff = await requireStaff(request, env)
  if (staff instanceof Response) return staff

  const url = new URL(request.url)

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

    const items = (result.results || []).map(fullListItem)
    return json({ columns: listColumns(), items })
  }

  const voidMatch = path.match(/^\/api\/hk\/admin\/temp\/overseas\/([^/]+)\/void$/)
  if (voidMatch && request.method === 'POST') {
    const id = decodeURIComponent(voidMatch[1])
    let body: { voided?: boolean }
    try {
      body = (await request.json()) as { voided?: boolean }
    } catch {
      return json({ error: 'bad_request', message: '請求格式錯誤' }, { status: 400 })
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

    return json({ ok: true, id, voided })
  }

  if (path === '/api/hk/admin/temp/overseas/export.csv' && request.method === 'GET') {
    const result = await env.TEMP_OVERSEAS_DB.prepare(
      `SELECT id, student_no, payload_json, schema_version, submitted_at, updated_at, voided_at, voided_by_staff_id
       FROM temp_overseas_submissions
       WHERE voided_at IS NULL
       ORDER BY updated_at DESC`,
    ).all<Row>()

    const rows = (result.results || []).map((row) =>
      toExportDisplayRow({
        id: row.id,
        schema_version: row.schema_version,
        submitted_at: row.submitted_at,
        updated_at: row.updated_at,
        payload: parsePayload(row.payload_json),
      }),
    )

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

  return json({ error: 'not_found', message: '找不到資源' }, { status: 404 })
}
