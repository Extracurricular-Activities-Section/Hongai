import { useCallback, useEffect, useMemo, useState } from 'react'

import { ErrorState, InlineNotice } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import {
  downloadTempOverseasCsv,
  listTempOverseas,
  voidTempOverseas,
  type TempOverseasListColumn,
  type TempOverseasListItem,
} from '@/features/temp-overseas/admin-api'
import { cn } from '@/lib/utils'

const DATETIME_COLUMNS = new Set(['submitted_at', 'updated_at', 'voided_at'])

function formatAdminDateTime(value: string): string {
  const ms = Date.parse(value)
  if (!Number.isFinite(ms)) return value
  return new Date(ms).toLocaleString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function cellValue(item: TempOverseasListItem, code: string): string {
  const raw = item[code]
  if (raw == null || raw === '') return '—'
  if (DATETIME_COLUMNS.has(code)) return formatAdminDateTime(raw)
  return raw
}

function stickyDataClass(code: string, kind: 'th' | 'td'): string | false {
  if (code === 'student_no') {
    return cn(
      'sticky left-[10rem] z-10 border-r min-w-[7rem]',
      kind === 'th' ? 'z-30 bg-surface-muted' : 'bg-background font-medium',
    )
  }
  if (code === 'name') {
    return cn(
      'sticky left-[17rem] z-10 border-r min-w-[6rem]',
      kind === 'th' ? 'z-30 bg-surface-muted' : 'bg-background',
    )
  }
  return false
}

const PAGE_SIZE = 50

export function AdminTempOverseasPage() {
  const [columns, setColumns] = useState<TempOverseasListColumn[]>([])
  const [items, setItems] = useState<TempOverseasListItem[]>([])
  const [includeVoided, setIncludeVoided] = useState(false)
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listTempOverseas(includeVoided, { limit: PAGE_SIZE, offset })
      setColumns(data.columns)
      setItems(data.items)
      setTotal(data.page?.total ?? data.items.length)
    } catch (err) {
      setError(err instanceof Error ? err.message : '載入失敗')
    } finally {
      setLoading(false)
    }
  }, [includeVoided, offset])

  useEffect(() => {
    setOffset(0)
  }, [includeVoided])

  useEffect(() => {
    void reload()
  }, [reload])

  const displayColumns = useMemo(() => {
    const preferred = ['student_no', 'name', 'submitted_at', 'updated_at']
    const rest = columns.filter((col) => !preferred.includes(col.code))
    const head = preferred
      .map((code) => columns.find((col) => col.code === code))
      .filter((col): col is TempOverseasListColumn => Boolean(col))
    return [...head, ...rest]
  }, [columns])

  async function onExport() {
    setNotice(null)
    setError(null)
    try {
      await downloadTempOverseasCsv()
      setNotice('已開始下載 CSV（可用 Excel 開啟）')
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯出失敗')
    }
  }

  async function onToggleVoid(item: TempOverseasListItem) {
    setBusyId(item.id)
    setError(null)
    try {
      await voidTempOverseas(item.id, !item.voided_at)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新失敗')
    } finally {
      setBusyId(null)
    }
  }

  const colSpan = displayColumns.length + 2

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page font-semibold text-foreground">臨時海外收件</h1>
          <p className="mt-1 text-sm text-subtle">
            公開臨時表單送件資料（D1）。表內直接顯示完整填答；匯出後供正式站匯入。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeVoided}
              onChange={(event) => setIncludeVoided(event.target.checked)}
            />
            含已作廢
          </label>
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={loading}>
            重新整理
          </Button>
          <Button type="button" onClick={() => void onExport()}>
            匯出 Excel（CSV）
          </Button>
        </div>
      </div>

      {notice ? <InlineNotice tone="positive">{notice}</InlineNotice> : null}
      {error ? <ErrorState title="無法完成操作" message={error} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-subtle">
        <span>
          共 {total} 筆｜本頁 {items.length} 筆
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || offset <= 0}
            onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
          >
            上一頁
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || offset + PAGE_SIZE >= total}
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
          >
            下一頁
          </Button>
        </div>
      </div>

      <div className="max-h-[min(70vh,720px)] overflow-auto rounded-lg border border-border">
        <table className="min-w-max border-separate border-spacing-0 text-left text-sm">
          <thead className="sticky top-0 z-20">
            <tr className="bg-surface-muted text-subtle">
              <th className="sticky left-0 z-30 min-w-[5.5rem] border-b border-r border-border bg-surface-muted px-3 py-2 font-medium">
                操作
              </th>
              <th className="sticky left-[5.5rem] z-30 min-w-[4.5rem] border-b border-r border-border bg-surface-muted px-3 py-2 font-medium">
                狀態
              </th>
              {displayColumns.map((col) => (
                <th
                  key={col.code}
                  className={cn(
                    'border-b border-border px-3 py-2 font-medium whitespace-nowrap',
                    stickyDataClass(col.code, 'th'),
                    col.code !== 'student_no' &&
                      col.code !== 'name' &&
                      'min-w-[10rem] max-w-[20rem]',
                  )}
                  title={col.code}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-3 py-6 text-subtle" colSpan={colSpan}>
                  載入中…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-subtle" colSpan={colSpan}>
                  尚無送件
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const voided = Boolean(item.voided_at)
                return (
                  <tr key={item.id} className="align-top">
                    <td className="sticky left-0 z-10 border-b border-r border-border bg-background px-3 py-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === item.id}
                        onClick={() => void onToggleVoid(item)}
                      >
                        {voided ? '取消作廢' : '作廢'}
                      </Button>
                    </td>
                    <td className="sticky left-[5.5rem] z-10 border-b border-r border-border bg-background px-3 py-2 whitespace-nowrap">
                      {voided ? '已作廢' : '有效'}
                    </td>
                    {displayColumns.map((col) => (
                      <td
                        key={col.code}
                        className={cn(
                          'border-b border-border px-3 py-2 whitespace-pre-wrap break-words',
                          stickyDataClass(col.code, 'td'),
                          col.code !== 'student_no' &&
                            col.code !== 'name' &&
                            'min-w-[10rem] max-w-[20rem]',
                        )}
                      >
                        {cellValue(item, col.code)}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
