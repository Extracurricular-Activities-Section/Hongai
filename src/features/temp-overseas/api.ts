import { ClientResponseError } from 'pocketbase'

import { staffPb, studentPb } from '@/lib/pocketbase'
import { sanitizeApiError } from '@/lib/utils'
import type { TempOverseasInput } from '@/lib/validation/temp-overseas'

export type TempOverseasSubmitResult = {
  ok: boolean
  student_no: string
  submitted_at: string
  updated_at: string
}

export type TempOverseasListColumn = {
  code: string
  label: string
}

/** Flat SurveyCake-style row: column codes → display strings + voided_at. */
export type TempOverseasListItem = Record<string, string> & {
  id: string
  voided_at: string | null
}

export type TempOverseasListResponse = {
  columns: TempOverseasListColumn[]
  items: TempOverseasListItem[]
}

function mapError(error: unknown, fallback: string): Error {
  if (error instanceof ClientResponseError) {
    const message = error.response?.message
    if (typeof message === 'string' && message.trim()) return new Error(message)
    if (error.status === 429) return new Error('送出過於頻繁，請稍後再試')
    if (error.status === 403) return new Error('無權限')
    if (error.status === 401) return new Error('請先登入')
  }
  sanitizeApiError(error)
  return new Error(fallback)
}

export async function submitTempOverseas(
  input: TempOverseasInput,
): Promise<TempOverseasSubmitResult> {
  try {
    return await studentPb.send<TempOverseasSubmitResult>('/api/hk/temp/overseas', {
      method: 'POST',
      body: input,
    })
  } catch (error) {
    throw mapError(error, '送出失敗，請稍後再試')
  }
}

export async function listTempOverseas(
  includeVoided = false,
): Promise<TempOverseasListResponse> {
  try {
    const data = await staffPb.send<TempOverseasListResponse>('/api/hk/admin/temp/overseas', {
      method: 'GET',
      query: includeVoided ? { include_voided: '1' } : undefined,
    })
    return {
      columns: data.columns || [],
      items: data.items || [],
    }
  } catch (error) {
    throw mapError(error, '載入失敗')
  }
}

export async function voidTempOverseas(id: string, voided: boolean): Promise<void> {
  try {
    await staffPb.send(`/api/hk/admin/temp/overseas/${encodeURIComponent(id)}/void`, {
      method: 'POST',
      body: { voided },
    })
  } catch (error) {
    throw mapError(error, '更新失敗')
  }
}

function filenameFrom(response: Response, fallback: string): string {
  const header = response.headers.get('Content-Disposition') || ''
  return /filename="([^"]+)"/i.exec(header)?.[1] || fallback
}

export async function downloadTempOverseasCsv(): Promise<void> {
  try {
    const url = `${staffPb.baseURL.replace(/\/+$/, '')}/api/hk/admin/temp/overseas/export.csv`
    const token = staffPb.authStore.token
    const response = await fetch(url, {
      headers: token ? { Authorization: token } : {},
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null
      throw new Error(body?.message || `匯出失敗（${response.status}）`)
    }
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filenameFrom(response, 'temp-overseas.csv')
    link.click()
    URL.revokeObjectURL(objectUrl)
  } catch (error) {
    if (error instanceof Error && !(error instanceof ClientResponseError)) throw error
    throw mapError(error, '匯出失敗')
  }
}
