import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from 'react-hook-form'
import { Field } from '@/components/common/field'
import { ErrorState, InlineNotice } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import {
  fetchTempOverseasConfig,
  submitTempOverseas,
  type TempOverseasPublicConfig,
} from '@/features/temp-overseas/api'
import { TurnstileWidget } from '@/features/temp-overseas/turnstile-widget'
import {
  CATEGORY_OPTIONS,
  DEPARTMENT_OPTIONS,
  DISABILITY_LEVEL_OPTIONS,
  DIVISION_OPTIONS,
  GRADE_OPTIONS,
  IDENTITY_TYPE_OPTIONS,
  OVERSEAS_GOAL_OPTIONS,
  PROGRAM_TYPE_OPTIONS,
  SPECIAL_PROOF_MAX_BYTES,
  OVERSEAS_PLAN_DOC_URL,
  TEMP_OVERSEAS_DOWNLOADS,
  WEAK_AID_LEVEL_OPTIONS,
  needsDisabilityLevel,
  needsOverseasGoalOtherDetail,
  needsSpecialProof,
  needsWeakAidLevel,
  tempOverseasSchema,
  type TempOverseasInput,
} from '@/lib/validation/temp-overseas'

const selectClassName =
  'flex h-10 w-full rounded-md border border-border bg-background px-3 text-base md:text-sm'

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || ''
/** 列印／另存為 PDF 時 document.title 作為預設檔名 */
const PRINT_PDF_FILENAME = '115學年度第二學期弘愛築夢-寒假期間(海外研修)'

const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const

function emptyMonthly(): TempOverseasInput['monthly_plan'] {
  return Object.fromEntries(MONTHS.map((m) => [m, ''])) as TempOverseasInput['monthly_plan']
}

function daysBetween(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null
  const a = Date.parse(`${start}T00:00:00+08:00`)
  const b = Date.parse(`${end}T00:00:00+08:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return Math.round((b - a) / 86_400_000) + 1
}

/** 表單儲存 YYYY-MM-DD；畫面／列印皆以 年/月/日 顯示 */
function isoToYmd(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  return match ? `${match[1]}/${match[2]}/${match[3]}` : iso
}

function ymdToIso(value: string): string {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(value.trim())
  if (!match) return value.trim()
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

/** 空白時日期選單預設停在 2027/01 */
const DATE_PICKER_DEFAULT = '2027-01-01'

function firstErrorPath(errors: FieldErrors): string | null {
  for (const [key, value] of Object.entries(errors)) {
    if (!value) continue
    if (typeof value === 'object' && 'message' in value && value.message) return key
    if (typeof value === 'object') {
      const nested = firstErrorPath(value as FieldErrors)
      if (nested) return `${key}.${nested}`
    }
  }
  return null
}

function scrollToFormIssue(path: string | null) {
  const candidates = path
    ? [
        document.getElementById(`${path}-error`),
        document.getElementById(path),
        document.querySelector(`[name="${path}"]`),
      ]
    : []
  const el =
    candidates.find((node): node is HTMLElement => node instanceof HTMLElement) ||
    document.getElementById('temp-overseas-submit-error')
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (el instanceof HTMLElement && 'focus' in el) {
    try {
      el.focus({ preventScroll: true })
    } catch {
      /* ignore non-focusable */
    }
  }
}

function DateYmdField({
  id,
  value,
  onCommit,
}: {
  id: string
  value: string
  onCommit: (iso: string) => void
}) {
  const [text, setText] = useState(() => isoToYmd(value || ''))

  useEffect(() => {
    setText(isoToYmd(value || ''))
  }, [value])

  function commitText(raw: string, syncPartial = false) {
    const iso = ymdToIso(raw)
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      setText(isoToYmd(iso))
      onCommit(iso)
      return
    }
    // Mobile: commit while typing once complete so submit without blur still works.
    if (syncPartial) return
    onCommit(raw.trim())
  }

  return (
    <>
      <div className="relative print:hidden">
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="年/月/日"
          autoComplete="off"
          enterKeyHint="done"
          className="pr-12"
          value={text}
          onChange={(event) => {
            const raw = event.target.value
            setText(raw)
            commitText(raw, true)
          }}
          onBlur={() => commitText(text)}
        />
        {/* Visual calendar affordance — not the click target. */}
        <span
          className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-12 items-center justify-center text-subtle"
          aria-hidden
        >
          <CalendarDays className="size-4" />
        </span>
        {/*
          Native date input overlays the icon so the tap/click is a direct
          user gesture on type=date. showPicker()/proxy click() from a sibling
          button fails on many mobile browsers (especially iOS Safari).
        */}
        <input
          type="date"
          aria-label="開啟日期選單"
          className="absolute inset-y-0 right-0 z-10 w-12 cursor-pointer opacity-0"
          value={value || DATE_PICKER_DEFAULT}
          onChange={(event) => {
            const next = event.target.value
            if (!next) return
            setText(isoToYmd(next))
            onCommit(next)
          }}
        />
      </div>
      <p className="hidden print:block text-sm text-foreground">{value ? isoToYmd(value) : '—'}</p>
    </>
  )
}

export function TempOverseasPage() {
  const [error, setError] = useState<string | null>(null)
  const [gate, setGate] = useState<TempOverseasPublicConfig>({
    open: true,
    message: '',
    closes_at: null,
    crypto: null,
  })
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileNonce, setTurnstileNonce] = useState(0)
  const [turnstileStatus, setTurnstileStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const onTurnstileToken = useCallback((token: string | null) => {
    setTurnstileToken(token)
  }, [])
  const onTurnstileStatus = useCallback((status: 'loading' | 'ready' | 'error') => {
    setTurnstileStatus(status)
  }, [])
  const retryTurnstile = useCallback(() => {
    setTurnstileToken(null)
    setTurnstileStatus('loading')
    setTurnstileNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchTempOverseasConfig().then((config) => {
      if (!cancelled) setGate(config)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const previous = document.title
    document.title = PRINT_PDF_FILENAME
    const onBeforePrint = () => {
      document.title = PRINT_PDF_FILENAME
      document.documentElement.classList.add('temp-overseas-printing')
    }
    const onAfterPrint = () => {
      document.documentElement.classList.remove('temp-overseas-printing')
    }
    window.addEventListener('beforeprint', onBeforePrint)
    window.addEventListener('afterprint', onAfterPrint)
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint)
      window.removeEventListener('afterprint', onAfterPrint)
      document.documentElement.classList.remove('temp-overseas-printing')
      document.title = previous
    }
  }, [])

  const printApplication = useCallback(() => {
    document.title = PRINT_PDF_FILENAME
    document.documentElement.classList.add('temp-overseas-printing')
    window.print()
  }, [])
  const [result, setResult] = useState<{
    student_no: string
    name: string
    submitted_at: string
    updated_at: string
  } | null>(null)

  const form = useForm<TempOverseasInput>({
    resolver: zodResolver(tempOverseasSchema) as Resolver<TempOverseasInput>,
    defaultValues: {
      application_identity_types: [],
      disability_level: '',
      weak_aid_level: '',
      special_approving_unit: '',
      special_proof_file: undefined,
      special_proof: null,
      has_applied_before: false,
      other_applied_categories: ['海外研修'],
      name: '',
      student_no: '',
      identity_number: '',
      gender: '',
      division: '',
      program_type: '',
      grade: '',
      department_name: '',
      phone: '',
      line_id: '',
      email: '',
      bank_account_registered: true,
      bank_account_note: '',
      overseas_goals: [],
      international_activity_detail: '',
      departure_date: '',
      return_date: '',
      destination_country_city: '',
      institution_name: '',
      institution_address: '',
      institution_url: '',
      institution_allowance: false,
      allowance_detail: '',
      applied_other_funding: false,
      other_funding_detail: '',
      requested_total: 0,
      living_expense: 0,
      outbound_flight: 0,
      return_flight: 0,
      conference_registration_fee: 0,
      activity_plan: '',
      other_requested_items: [],
      monthly_plan: emptyMonthly(),
      student_confirmed: false,
      joined_overseas_line: false,
    },
  })

  const items = useFieldArray({ control: form.control, name: 'other_requested_items' })
  const departure = useWatch({ control: form.control, name: 'departure_date' })
  const returnDate = useWatch({ control: form.control, name: 'return_date' })
  const identityTypes = useWatch({ control: form.control, name: 'application_identity_types' })
  const bankRegistered = useWatch({ control: form.control, name: 'bank_account_registered' })
  const allowance = useWatch({ control: form.control, name: 'institution_allowance' })
  const otherFunding = useWatch({ control: form.control, name: 'applied_other_funding' })
  const showDisabilityLevel = needsDisabilityLevel(identityTypes)
  const showWeakAidLevel = needsWeakAidLevel(identityTypes)
  const showSpecialProof = needsSpecialProof(identityTypes)
  const overseasGoals = useWatch({ control: form.control, name: 'overseas_goals' })
  const showOverseasGoalOther = needsOverseasGoalOtherDetail(overseasGoals)
  const computedDays = useMemo(() => daysBetween(departure || '', returnDate || ''), [departure, returnDate])
  const datesIncomplete = Boolean(departure) !== Boolean(returnDate)
  const datesInverted =
    Boolean(departure) &&
    Boolean(returnDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(departure || '') &&
    /^\d{4}-\d{2}-\d{2}$/.test(returnDate || '') &&
    computedDays == null
  const submitting = form.formState.isSubmitting

  useEffect(() => {
    if (computedDays != null) {
      form.setValue('total_days', computedDays, { shouldValidate: true })
    }
  }, [computedDays, form])

  useEffect(() => {
    if (!showDisabilityLevel && form.getValues('disability_level')) {
      form.setValue('disability_level', '', { shouldValidate: true })
    }
  }, [form, showDisabilityLevel])

  useEffect(() => {
    if (!showWeakAidLevel && form.getValues('weak_aid_level')) {
      form.setValue('weak_aid_level', '', { shouldValidate: true })
    }
  }, [form, showWeakAidLevel])

  useEffect(() => {
    if (!showSpecialProof) {
      if (form.getValues('special_approving_unit')) {
        form.setValue('special_approving_unit', '', { shouldValidate: true })
      }
      if (form.getValues('special_proof_file')) {
        form.setValue('special_proof_file', undefined, { shouldValidate: true })
      }
      if (form.getValues('special_proof')) {
        form.setValue('special_proof', null, { shouldValidate: true })
      }
    }
  }, [form, showSpecialProof])

  useEffect(() => {
    if (!showOverseasGoalOther && form.getValues('international_activity_detail')) {
      form.setValue('international_activity_detail', '', { shouldValidate: true })
    }
  }, [form, showOverseasGoalOther])

  async function readProofFile(file: File): Promise<{ name: string; mime: string; data: string }> {
    if (file.size > SPECIAL_PROOF_MAX_BYTES) {
      throw new Error('證明檔案請小於 1.5MB')
    }
    const buffer = await file.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!)
    return {
      name: file.name,
      mime: file.type || 'application/octet-stream',
      data: btoa(binary),
    }
  }

  function onInvalid(errors: FieldErrors<TempOverseasInput>) {
    const path = firstErrorPath(errors)
    setError('尚有欄位未完成或格式不符，請檢查標示錯誤的項目後再送出。')
    window.setTimeout(() => scrollToFormIssue(path), 50)
  }

  async function onSubmit(values: TempOverseasInput) {
    setError(null)
    if (!gate.open) {
      setError(gate.message || '表單目前未開放')
      scrollToFormIssue(null)
      return
    }
    if (!gate.crypto) {
      setError('加密通道未就緒，請重新整理後再試')
      scrollToFormIssue(null)
      return
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError(
        turnstileStatus === 'error'
          ? '人機驗證無法完成。請點「重新驗證」，或改用系統瀏覽器（Chrome／Safari）開啟本頁後再送出。'
          : '請先完成下方人機驗證（勾選／等待通過）後再送出。',
      )
      window.setTimeout(() => {
        document.getElementById('temp-overseas-turnstile')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        })
      }, 50)
      return
    }
    try {
      const requireProof = needsSpecialProof(values.application_identity_types)
      const rawFile = values.special_proof_file
      const file =
        typeof FileList !== 'undefined' && rawFile instanceof FileList
          ? rawFile[0]
          : rawFile instanceof File
            ? rawFile
            : null
      const special_proof = requireProof && file ? await readProofFile(file) : null
      if (requireProof && !special_proof) {
        setError('請上傳單位通過證明文件')
        return
      }

      const { special_proof_file: _omitFile, overseas_goals, ...rest } = values
      const payload = {
        ...rest,
        overseas_goals,
        overseas_goal: overseas_goals[0] || '',
        disability_level: needsDisabilityLevel(values.application_identity_types)
          ? values.disability_level || ''
          : '',
        weak_aid_level: needsWeakAidLevel(values.application_identity_types)
          ? values.weak_aid_level || ''
          : '',
        special_approving_unit: requireProof ? values.special_approving_unit || '' : '',
        special_proof,
        total_days: computedDays || values.total_days || 1,
        line_id: values.line_id || '',
        bank_account_note: values.bank_account_note || '',
        international_activity_detail: needsOverseasGoalOtherDetail(overseas_goals)
          ? values.international_activity_detail || ''
          : '',
        institution_address: values.institution_address || '',
        institution_url: values.institution_url || '',
        allowance_detail: values.allowance_detail || '',
        other_funding_detail: values.other_funding_detail || '',
        activity_plan: values.activity_plan || '',
        monthly_plan: Object.fromEntries(
          MONTHS.map((m) => [m, values.monthly_plan[m]?.trim() || '無']),
        ) as TempOverseasInput['monthly_plan'],
      }
      const data = await submitTempOverseas(
        payload as TempOverseasInput,
        gate.crypto,
        turnstileToken,
      )
      setResult({
        student_no: data.student_no,
        name: values.name.trim(),
        submitted_at: data.submitted_at,
        updated_at: data.updated_at,
      })
      setTurnstileToken(null)
      setTurnstileNonce((n) => n + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setTurnstileToken(null)
      setTurnstileNonce((n) => n + 1)
      setError(err instanceof Error ? err.message : '送出失敗，請稍後再試。')
      window.setTimeout(() => scrollToFormIssue(null), 50)
    }
  }

  function toggleCategory(value: string, checked: boolean) {
    const current = form.getValues('other_applied_categories') || []
    form.setValue(
      'other_applied_categories',
      checked ? [...current, value] : current.filter((item) => item !== value),
      { shouldValidate: true },
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-10 pb-16 print:mx-0 print:max-w-none print:space-y-6 print:pb-0">
      {result ? (
        <div className="space-y-6 print:hidden">
          <h1 className="text-page font-semibold text-foreground">已收到海外研修申請</h1>
          <InlineNotice tone="positive">
            {result.student_no} {result.name}{' '}
            的資料已送出。如需更正，可再次填寫送出。
          </InlineNotice>
          <dl className="space-y-2 text-sm">
            <div className="flex gap-3">
              <dt className="w-28 text-subtle">送件時間</dt>
              <dd>{new Date(result.submitted_at).toLocaleString('zh-TW')}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-28 text-subtle">更新時間</dt>
              <dd>{new Date(result.updated_at).toLocaleString('zh-TW')}</dd>
            </div>
          </dl>
          <InlineNotice>
            系統已嘗試寄送確認信至您填寫的 EMAIL，並通知承辦單位。請列印申請表（含簽核欄），交系輔導老師簽名後繳交；目的地請選「另存為 PDF」。
          </InlineNotice>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={printApplication}>
              列印申請表
            </Button>
          </div>
        </div>
      ) : null}

      <div className={`temp-overseas-sheet space-y-10 print:space-y-6${result ? ' hidden print:block' : ''}`}>
      <section className="space-y-3">
        <h1 className="text-page font-semibold text-foreground">{PRINT_PDF_FILENAME}</h1>
      </section>

      <section
        className="space-y-3 rounded-lg border border-border bg-card p-5 print:border-black"
        aria-labelledby="temp-overseas-notice-title"
      >
        <h2 id="temp-overseas-notice-title" className="text-section font-semibold">
          公告
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground">
          <li>
            學生針對海外研修自主規劃學習計畫，透過短期研習、參觀見習、實地實習、論文(作品)發表、競賽參與或其他方式提升國際視野與就業競爭力，核予助學金。
          </li>
          <li>學生成績表現優異者或達到預期目標者，另核發獎勵金。</li>
          <li>每名學生必須至少申請2項以上，以符合補助資格。</li>
          <li>各項助學金申請金額，需經弘愛築夢助學金審查小組會議審核確認後公布。</li>
        </ul>
      </section>

      <section className="space-y-3 rounded-lg border border-border bg-card p-5 print:hidden">
        <h2 className="text-section font-semibold">資料下載</h2>
        <ul className="space-y-2 text-sm">
          {TEMP_OVERSEAS_DOWNLOADS.map((item) => (
            <li key={item.file}>
              <a
                href={'href' in item && item.href ? item.href : `/temp-overseas/${encodeURIComponent(item.file)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-4 hover:text-accent-strong"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <form
        className="space-y-10"
        onSubmit={form.handleSubmit(onSubmit, onInvalid)}
        noValidate
      >
        {error ? (
          <div id="temp-overseas-submit-error">
            <ErrorState title="無法送出" message={error} />
          </div>
        ) : null}

        <section className="space-y-4">
          <h2 className="text-section font-semibold print-section-title">一、申請資格</h2>
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">
              申請身分
              <span className="ml-1 text-danger" aria-hidden>
                *
              </span>
              <span className="sr-only">（單選、必填）</span>
            </legend>
            <div className="flex flex-col gap-2">
              {IDENTITY_TYPE_OPTIONS.map((option) => (
                <label key={option} className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="application_identity_types"
                    className="mt-0.5"
                    checked={(identityTypes || [])[0] === option}
                    onChange={() =>
                      form.setValue('application_identity_types', [option], { shouldValidate: true })
                    }
                  />
                  {option}
                </label>
              ))}
            </div>
            <p className="text-meta text-muted-foreground">經查驗未符合身分者，需繳回全額補助費用。</p>
            {form.formState.errors.application_identity_types ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.application_identity_types.message}
              </p>
            ) : null}
          </fieldset>
          {showDisabilityLevel ? (
            <Field
              id="disability_level"
              label="身心障礙(級距)"
              required
              error={form.formState.errors.disability_level?.message}
            >
              <select
                id="disability_level"
                className={selectClassName}
                {...form.register('disability_level')}
              >
                <option value="">請選擇</option>
                {DISABILITY_LEVEL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {showWeakAidLevel ? (
            <Field
              id="weak_aid_level"
              label="弱勢助學金補助級別"
              required
              error={form.formState.errors.weak_aid_level?.message}
            >
              <select
                id="weak_aid_level"
                className={selectClassName}
                {...form.register('weak_aid_level')}
              >
                <option value="">請選擇</option>
                {WEAK_AID_LEVEL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {showSpecialProof ? (
            <div className="space-y-4 rounded-lg border border-border bg-surface-muted/40 p-4 print:border-black">
              <p className="text-sm text-subtle">
                選擇「其他因特殊情況需協助」時，須經學校單位通過，並上傳證明文件。
              </p>
              <Field
                id="special_approving_unit"
                label="通過單位名稱"
                required
                error={form.formState.errors.special_approving_unit?.message}
              >
                <Input
                  id="special_approving_unit"
                  placeholder="例：學務處／輔導中心"
                  {...form.register('special_approving_unit')}
                />
              </Field>
              <Field
                id="special_proof_file"
                label="單位通過證明"
                required
                description="PDF／圖片，限 1.5MB"
                error={
                  typeof form.formState.errors.special_proof_file?.message === 'string'
                    ? form.formState.errors.special_proof_file.message
                    : undefined
                }
                className="print:hidden"
              >
                <Input
                  id="special_proof_file"
                  type="file"
                  accept=".pdf,image/*"
                  {...form.register('special_proof_file')}
                />
              </Field>
            </div>
          ) : null}
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">曾經申請弘愛築夢助學金嗎？</legend>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={form.watch('has_applied_before') === true}
                  onChange={() => form.setValue('has_applied_before', true, { shouldValidate: true })}
                />
                是
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={form.watch('has_applied_before') === false}
                  onChange={() => form.setValue('has_applied_before', false, { shouldValidate: true })}
                />
                否
              </label>
            </div>
            {form.formState.errors.has_applied_before ? (
              <p className="text-sm text-destructive">{form.formState.errors.has_applied_before.message}</p>
            ) : null}
          </fieldset>
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">必須至少提出兩項以上之申請</legend>
            <p className="text-meta text-muted-foreground">請勾選兩項含以上申請類別</p>
            <div className="flex flex-wrap gap-3">
              {CATEGORY_OPTIONS.map((option) => (
                <label key={option} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={(form.watch('other_applied_categories') || []).includes(option)}
                    onChange={(event) => toggleCategory(option, event.target.checked)}
                  />
                  {option}
                </label>
              ))}
            </div>
            {form.formState.errors.other_applied_categories ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.other_applied_categories.message}
              </p>
            ) : null}
          </fieldset>
        </section>

        <section className="space-y-4">
          <h2 className="text-section font-semibold print-section-title">二、基本資料</h2>
          <div className="grid items-stretch gap-4 sm:grid-cols-2 print:grid-cols-1 print:items-start">
            <Field id="name" label="姓名" required error={form.formState.errors.name?.message}>
              <Input id="name" {...form.register('name')} />
            </Field>
            <Field
              id="student_no"
              label="學號"
              required
              note="英文字母需大寫"
              error={form.formState.errors.student_no?.message}
            >
              <Input
                id="student_no"
                className="uppercase"
                {...form.register('student_no', {
                  onBlur: (event) =>
                    form.setValue('student_no', event.target.value.toUpperCase(), {
                      shouldValidate: true,
                    }),
                })}
              />
            </Field>
            <Field
              id="identity_number"
              label="身分證字號"
              required
              note="英文字母需大寫"
              error={form.formState.errors.identity_number?.message}
            >
              <Input
                id="identity_number"
                autoComplete="off"
                className="uppercase"
                {...form.register('identity_number', {
                  onBlur: (event) =>
                    form.setValue('identity_number', event.target.value.toUpperCase(), {
                      shouldValidate: true,
                    }),
                })}
              />
            </Field>
            <Field id="gender" label="性別" required error={form.formState.errors.gender?.message}>
              <select
                id="gender"
                className={selectClassName}
                {...form.register('gender')}
              >
                <option value="">請選擇</option>
                <option value="生理男">生理男</option>
                <option value="生理女">生理女</option>
                <option value="其他">其他</option>
              </select>
            </Field>
            <Field id="division" label="部別" required error={form.formState.errors.division?.message}>
              <select id="division" className={selectClassName} {...form.register('division')}>
                <option value="">請選擇</option>
                {DIVISION_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="program_type"
              label="制別"
              required
              error={form.formState.errors.program_type?.message}
            >
              <select id="program_type" className={selectClassName} {...form.register('program_type')}>
                <option value="">請選擇</option>
                {PROGRAM_TYPE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="grade" label="年級" required error={form.formState.errors.grade?.message}>
              <select id="grade" className={selectClassName} {...form.register('grade')}>
                <option value="">請選擇</option>
                {GRADE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="department_name"
              label="科系"
              required
              error={form.formState.errors.department_name?.message}
            >
              <select
                id="department_name"
                className={selectClassName}
                {...form.register('department_name')}
              >
                <option value="">請選擇</option>
                {DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="phone"
              label="連絡電話"
              required
              note="填寫範例：0912-345678"
              error={form.formState.errors.phone?.message}
            >
              <Input id="phone" placeholder="0912-345678" {...form.register('phone')} />
            </Field>
            <Field id="line_id" label="LINE ID" required error={form.formState.errors.line_id?.message}>
              <Input id="line_id" {...form.register('line_id')} />
            </Field>
            <Field id="email" label="EMAIL" required error={form.formState.errors.email?.message}>
              <Input id="email" type="email" {...form.register('email')} />
            </Field>
          </div>
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">
              已於本校學生系統建置銀行或郵局帳號
              <span className="ml-1 text-danger" aria-hidden>
                *
              </span>
              <span className="sr-only">（必填）</span>
            </legend>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={bankRegistered === true}
                  onChange={() => form.setValue('bank_account_registered', true, { shouldValidate: true })}
                />
                是
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={bankRegistered === false}
                  onChange={() => form.setValue('bank_account_registered', false, { shouldValidate: true })}
                />
                否
              </label>
            </div>
          </fieldset>
          {bankRegistered === false ? (
            <Field
              id="bank_account_note"
              label="無法提供銀行帳號原因"
              required
              error={form.formState.errors.bank_account_note?.message}
            >
              <Textarea id="bank_account_note" rows={3} {...form.register('bank_account_note')} />
            </Field>
          ) : null}
        </section>

        <section className="space-y-4">
          <h2 className="text-section font-semibold print-section-title">三、海外研修規劃</h2>
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">
              目標（出國目的）
              <span className="ml-1 text-danger" aria-hidden>
                *
              </span>
              <span className="sr-only">（單選、必填）</span>
            </legend>
            <div className="flex flex-col gap-2">
              {OVERSEAS_GOAL_OPTIONS.map((option) => (
                <label key={option} className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="overseas_goals"
                    className="mt-0.5"
                    checked={(overseasGoals || [])[0] === option}
                    onChange={() =>
                      form.setValue('overseas_goals', [option], { shouldValidate: true })
                    }
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
            {form.formState.errors.overseas_goals ? (
              <p className="text-sm text-destructive">{form.formState.errors.overseas_goals.message}</p>
            ) : null}
          </fieldset>
          {showOverseasGoalOther ? (
            <Field
              id="international_activity_detail"
              label="其他國際交流活動：（請詳述）"
              required
              error={form.formState.errors.international_activity_detail?.message}
            >
              <Textarea
                id="international_activity_detail"
                rows={3}
                {...form.register('international_activity_detail')}
              />
            </Field>
          ) : null}
          <div className="grid items-stretch gap-4 sm:grid-cols-2 print:grid-cols-1 print:items-start">
            <Field
              id="departure_date"
              label="預計出國時間"
              required
              error={form.formState.errors.departure_date?.message}
            >
              <DateYmdField
                id="departure_date"
                value={departure || ''}
                onCommit={(next) =>
                  form.setValue('departure_date', next, { shouldValidate: true, shouldDirty: true })
                }
              />
            </Field>
            <Field
              id="return_date"
              label="預計回國時間"
              required
              error={form.formState.errors.return_date?.message}
            >
              <DateYmdField
                id="return_date"
                value={returnDate || ''}
                onCommit={(next) =>
                  form.setValue('return_date', next, { shouldValidate: true, shouldDirty: true })
                }
              />
            </Field>
          </div>
          {computedDays != null ? (
            <p
              className="rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-sm font-medium text-foreground"
              aria-live="polite"
            >
              共計天數：{computedDays} 天
            </p>
          ) : (
            <p className="text-sm text-subtle" aria-live="polite">
              共計天數：
              {datesInverted
                ? '回國日期不可早於出國日期'
                : datesIncomplete
                  ? '請同時選擇出國與回國日期'
                  : '—'}
            </p>
          )}
          <Field id="destination_country_city" label="預計前往國家及城市" error={form.formState.errors.destination_country_city?.message}>
            <Input id="destination_country_city" {...form.register('destination_country_city')} />
          </Field>
          <Field id="institution_name" label="機構名稱" error={form.formState.errors.institution_name?.message}>
            <Input id="institution_name" {...form.register('institution_name')} />
          </Field>
          <Field id="institution_address" label="機構地址" error={form.formState.errors.institution_address?.message}>
            <Input id="institution_address" {...form.register('institution_address')} />
          </Field>
          <Field
            id="institution_url"
            label="機構網址"
            note="僅限網址"
            error={form.formState.errors.institution_url?.message}
          >
            <Input
              id="institution_url"
              type="url"
              inputMode="url"
              placeholder="https://"
              {...form.register('institution_url')}
            />
          </Field>
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">機構是否提供津貼</legend>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={allowance === true}
                  onChange={() => form.setValue('institution_allowance', true, { shouldValidate: true })}
                />
                是
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={allowance === false}
                  onChange={() => form.setValue('institution_allowance', false, { shouldValidate: true })}
                />
                否
              </label>
            </div>
          </fieldset>
          {allowance === true ? (
            <Field
              id="allowance_detail"
              label="津貼說明"
              description="請敘明提供那些津貼"
              error={form.formState.errors.allowance_detail?.message}
            >
              <Textarea
                id="allowance_detail"
                rows={3}
                placeholder="請敘明提供那些津貼"
                {...form.register('allowance_detail')}
              />
            </Field>
          ) : null}
          <fieldset className="space-y-2 print-field-unit print:break-inside-avoid">
            <legend className="text-sm font-medium">是否申請過其他計畫經費補助</legend>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={otherFunding === true}
                  onChange={() => form.setValue('applied_other_funding', true, { shouldValidate: true })}
                />
                是
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={otherFunding === false}
                  onChange={() => form.setValue('applied_other_funding', false, { shouldValidate: true })}
                />
                否
              </label>
            </div>
          </fieldset>
          {otherFunding === true ? (
            <Field
              id="other_funding_detail"
              label="其他計畫經費說明"
              description="請敘明申請過哪些計畫經費補助"
              error={form.formState.errors.other_funding_detail?.message}
            >
              <Textarea
                id="other_funding_detail"
                rows={3}
                placeholder="請敘明申請過哪些計畫經費補助"
                {...form.register('other_funding_detail')}
              />
            </Field>
          ) : null}
        </section>

        <section className="space-y-4">
          <div className="space-y-4 print-avoid-break print:break-inside-avoid">
            <h2 className="text-section font-semibold print-section-title">四、補助經費與活動規劃</h2>
            <aside
              className="space-y-3 rounded-lg border border-border bg-card p-5 text-sm leading-relaxed print-field-unit print:break-inside-avoid print:border-black"
              aria-labelledby="funding-plan-notice-title"
            >
              <h3 id="funding-plan-notice-title" className="font-semibold text-foreground">
                【助學金規劃】
              </h3>
              <p>請依照自己計畫執行內容填寫以下欄位</p>
              <div className="space-y-1 text-subtle">
                <p className="font-medium text-foreground">範例：</p>
                <ul className="list-none space-y-1">
                  <li>希望補助總金額：59000</li>
                  <li>生活費：20000</li>
                  <li>機票(去)費用：7000</li>
                  <li>機票(回)費用：7000</li>
                  <li>參加研討會-報名費：20000</li>
                  <li>活動規劃：至韓國首爾參加OO競賽</li>
                  <li>希望補助項目：材料費</li>
                  <li>規劃金額：5000</li>
                </ul>
              </div>
            </aside>
          </div>
          <div className="grid items-stretch gap-4 sm:grid-cols-2 print:grid-cols-1 print:items-start">
            <Field
              id="requested_total"
              label="希望補助總金額"
              note="＝生活費＋機票(去)＋機票(回)＋研討會報名費＋規劃金額"
              error={form.formState.errors.requested_total?.message}
            >
              <Input id="requested_total" type="number" min={0} step={1} {...form.register('requested_total')} />
            </Field>
            <Field
              id="living_expense"
              label="生活費"
              note="若無此費用請填０"
              error={form.formState.errors.living_expense?.message}
            >
              <Input id="living_expense" type="number" min={0} step={1} {...form.register('living_expense')} />
            </Field>
            <Field
              id="outbound_flight"
              label="機票（去程）"
              note="需檢附收據實報實銷，若無此費用請填０"
              error={form.formState.errors.outbound_flight?.message}
            >
              <Input id="outbound_flight" type="number" min={0} step={1} {...form.register('outbound_flight')} />
            </Field>
            <Field
              id="return_flight"
              label="機票（回程）"
              note="需檢附收據實報實銷，若無此費用請填０"
              error={form.formState.errors.return_flight?.message}
            >
              <Input id="return_flight" type="number" min={0} step={1} {...form.register('return_flight')} />
            </Field>
            <Field
              id="conference_registration_fee"
              label="參加研討會－報名費"
              note="需檢附收據實報實銷，若無此費用請填０"
              error={form.formState.errors.conference_registration_fee?.message}
            >
              <Input
                id="conference_registration_fee"
                type="number"
                min={0}
                step={1}
                {...form.register('conference_registration_fee')}
              />
            </Field>
          </div>
          <Field id="activity_plan" label="活動規劃" error={form.formState.errors.activity_plan?.message}>
            <Textarea id="activity_plan" rows={4} {...form.register('activity_plan')} />
          </Field>
          <div className={`space-y-3${items.fields.length === 0 ? ' print:hidden' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-medium">其他希望補助項目</h3>
                <p className="text-meta text-muted-foreground">除生活費及機票費以外，其他希望補助項目</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="print:hidden"
                onClick={() => items.append({ item_name: '', amount: 0 })}
              >
                新增項目
              </Button>
            </div>
            {items.fields.map((field, index) => (
              <div key={field.id} className="space-y-1.5">
                <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
                  <Input placeholder="項目名稱" {...form.register(`other_requested_items.${index}.item_name`)} />
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    placeholder="金額"
                    {...form.register(`other_requested_items.${index}.amount`)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="print:hidden"
                    onClick={() => items.remove(index)}
                  >
                    移除
                  </Button>
                </div>
                <p className="text-meta text-muted-foreground">除生活費及機票費以外，其他規劃金額</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="space-y-4 print-avoid-break print:break-inside-avoid">
            <h2 className="text-section font-semibold print-section-title">五、月份執行規劃</h2>
            <aside
              className="space-y-3 rounded-lg border border-border bg-card p-5 text-sm leading-relaxed print-field-unit print:break-inside-avoid print:border-black"
              aria-labelledby="monthly-plan-notice-title"
            >
              <h3 id="monthly-plan-notice-title" className="font-semibold text-foreground">
                【期程規劃】
              </h3>
              <p>請依照自己計畫執行內容填寫1月至12月期程規劃『若當月份無規劃，請填無』</p>
              <div className="space-y-1 text-subtle">
                <p className="font-medium text-foreground">範例：</p>
                <ul className="list-none space-y-1">
                  <li>1月份：練習OO比賽(可寫出練習項目或執行方法)</li>
                  <li>2月份：與指導老師討作品呈現</li>
                  <li>3月份：3月20日參加OO比賽</li>
                  <li>4月份：無</li>
                  <li>(以此類推)</li>
                </ul>
              </div>
            </aside>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-1 print:items-start">
            {MONTHS.map((month) => (
              <Field key={month} id={`monthly_${month}`} label={`${month} 月份`}>
                <Input id={`monthly_${month}`} placeholder="無" {...form.register(`monthly_plan.${month}`)} />
              </Field>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-border p-5 print:border-0 print:p-0 print:shadow-none">
          <h2 id="temp-overseas-confirm-section" className="text-section font-semibold scroll-mt-6 print-section-title">
            六、申請學生與系輔導老師確認
          </h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-subtle">
            <li>
              <p>本人已加入「海外研修」LINE 群組，並將名稱改為學號／姓名。</p>
              <p className="mt-1">
                <a
                  href="https://line.me/ti/g2/DnH9C44NhABUukgBkV_i3egeuhHh2D5J1YARAQ?utm_source=invitation&utm_medium=QR_code&utm_campaign=default"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground underline underline-offset-4 hover:text-accent-strong"
                >
                  加入海外研修 LINE 社群
                </a>
              </p>
            </li>
            <li>若獲補助，將配合學務處規定繳交學習報告。</li>
            <li>若未如期繳交學習報告，需繳回已發放之補助，且未來一年無法再申請。</li>
            <li>送出後請列印本表，完成下方紙本簽名與系輔導老師確認後繳交。</li>
            <li>
              <p>
                申請海外研修者請先下載
                <a
                  href={OVERSEAS_PLAN_DOC_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mx-1 font-medium text-foreground underline underline-offset-4 hover:text-accent-strong"
                >
                  海外活動計畫書
                </a>
                填寫後列印，連同申請書一併繳交至課指組(H101)
              </p>
              <p className="mt-1">註：計畫執行完畢回國後，應繳交相關收據(生活費除外)</p>
            </li>
            <li>
              <p className="font-medium text-foreground">注意事項：</p>
              <p className="mt-1">
                學生自主學習計畫經弘愛築夢助學金審查小組會議審查通過後，始得先核發1/3助學金。爾後，學生依計畫執行，其執行報告審核通過後，再分次各核發2/3助學金。學生若因練習材料費、購買書籍或其他因素須於第一、二次核發較高比例助學金額，得於自主學習計畫書敘明需求，經系輔導教師及審查小組會議審核通過後實支。
              </p>
              <p className="mt-2 break-words font-medium text-foreground">
                ★若有任何疑問，請洽承辦單位：課指組學姊，分機1506或直接親洽辦公室毓麟館H101，請務必加入本項目
                <a
                  href="https://line.me/ti/g2/DnH9C44NhABUukgBkV_i3egeuhHh2D5J1YARAQ?utm_source=invitation&utm_medium=QR_code&utm_campaign=default"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-accent-strong"
                >
                  (海外研修)社群
                </a>
                ★
              </p>
            </li>
          </ol>

          {/* 紙本簽核區：螢幕隱藏；列印用 separate 單邊框，避免垂直線階梯錯位 */}
          <table className="temp-overseas-sign-table print-last-block print-avoid-break hidden w-full text-sm print:table">
            <colgroup>
              <col className="sign-label" />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <th scope="row" className="bg-white px-3 py-3 text-left align-middle font-medium">
                  申請學生簽名：
                </th>
                <td className="px-3 py-8" aria-hidden />
              </tr>
              <tr>
                <th scope="row" className="bg-white px-3 py-3 text-left align-top font-medium">
                  系輔導老師確認：
                </th>
                <td className="px-3 py-3">
                  <ul className="space-y-1 text-foreground">
                    <li>□ 1. 已檢視學生規劃確實可行。</li>
                    <li>□ 2. 學生規劃執行期間填寫正確。</li>
                    <li>□ 3. 學生各項補助金額加總正確。</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th scope="row" className="bg-white px-3 py-3 text-left align-middle font-medium">
                  系輔導老師意見：
                </th>
                <td className="px-3 py-8" aria-hidden />
              </tr>
              <tr>
                <th scope="row" className="bg-white px-3 py-3 text-left align-middle font-medium">
                  系輔導老師簽名：
                </th>
                <td className="px-3 py-8" aria-hidden />
              </tr>
            </tbody>
          </table>

          <div className="space-y-4 print:hidden">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" {...form.register('student_confirmed')} />
              <span>
                本人已閱讀並同意以上
                <a
                  href="#temp-overseas-confirm-section"
                  className="underline underline-offset-4 hover:text-accent-strong"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    document
                      .getElementById('temp-overseas-confirm-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  確認事項
                </a>
                （送出前必勾）
                <span className="ml-1 text-danger" aria-hidden>
                  *
                </span>
                <span className="sr-only">（必填）</span>
              </span>
            </label>
            {form.formState.errors.student_confirmed ? (
              <p className="text-sm text-destructive">{form.formState.errors.student_confirmed.message}</p>
            ) : null}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" {...form.register('joined_overseas_line')} />
              <span>
                本人已加入
                <a
                  href="https://line.me/ti/g2/DnH9C44NhABUukgBkV_i3egeuhHh2D5J1YARAQ?utm_source=invitation&utm_medium=QR_code&utm_campaign=default"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-accent-strong"
                  onClick={(event) => event.stopPropagation()}
                >
                  海外研修 LINE社群
                </a>
                <span className="ml-1 text-danger" aria-hidden>
                  *
                </span>
                <span className="sr-only">（必填）</span>
              </span>
            </label>
            {form.formState.errors.joined_overseas_line ? (
              <p className="text-sm text-destructive">{form.formState.errors.joined_overseas_line.message}</p>
            ) : null}
            {!gate.open ? (
              <InlineNotice tone="attention">{gate.message || '表單目前未開放填寫。'}</InlineNotice>
            ) : null}
            {TURNSTILE_SITE_KEY ? (
              <div id="temp-overseas-turnstile" className="space-y-2">
                <p className="text-sm font-medium text-foreground">人機驗證</p>
                <TurnstileWidget
                  key={turnstileNonce}
                  siteKey={TURNSTILE_SITE_KEY}
                  onToken={onTurnstileToken}
                  onStatus={onTurnstileStatus}
                />
                {!turnstileToken && turnstileStatus !== 'error' ? (
                  <p className="text-sm text-subtle">
                    {turnstileStatus === 'loading'
                      ? '人機驗證載入中，請稍候…'
                      : '請完成上方驗證後再按送出（部分 Android／App 內建瀏覽器需改用 Chrome 開啟）。'}
                  </p>
                ) : null}
                {turnstileStatus === 'error' ? (
                  <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    <p>
                      人機驗證無法載入。請改用系統瀏覽器（Chrome／Safari）開啟本頁，或切換網路／熱點後再試。若仍失敗，請聯絡課指組（分機
                      1506）。
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={retryTurnstile}>
                      重新驗證
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={submitting || !gate.open || !gate.crypto}>
                {submitting ? '送出中…' : '送出申請'}
              </Button>
            </div>
            <p className="text-meta text-muted-foreground">送出申請成功後，即可列印／另存 PDF。</p>
          </div>
        </section>
      </form>
      </div>
    </div>
  )
}
