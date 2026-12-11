/**
 * Temporary overseas public form — validation + CSV export contract.
 * Schema: docs/superpowers/specs/2026-12-10-temp-overseas-form-design.md
 */

export const TEMP_OVERSEAS_SCHEMA_VERSION = 'temp_overseas_word_v1'

export type TempOverseasSpecialProof = {
  name: string
  mime: string
  data: string
}

export type TempOverseasPayload = {
  application_identity_types: string[]
  disability_level: string
  weak_aid_level: string
  special_approving_unit: string
  special_proof: TempOverseasSpecialProof | null
  has_applied_before: boolean
  other_applied_categories: string[]
  name: string
  student_no: string
  identity_number: string
  gender: string
  division: string
  program_type: string
  grade: string
  department_name: string
  phone: string
  line_id: string
  email: string
  bank_account_registered: boolean
  bank_account_note: string
  overseas_goal: string
  international_activity_detail: string
  departure_date: string
  return_date: string
  total_days: number
  destination_country_city: string
  institution_name: string
  institution_address: string
  institution_url: string
  institution_allowance: boolean
  allowance_detail: string
  applied_other_funding: boolean
  other_funding_detail: string
  requested_total: number
  living_expense: number
  outbound_flight: number
  return_flight: number
  conference_registration_fee: number
  activity_plan: string
  other_requested_items: Array<{ item_name: string; amount: number }>
  monthly_plan: Record<string, string>
  student_confirmed: boolean
  joined_overseas_line: boolean
}

export class TempOverseasHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const IDENTITY_RE = /^[A-Z][0-9]{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const

const str = (value: unknown): string => (value == null ? '' : String(value)).trim()

const bool = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') return value
  if (value === 'true' || value === '1') return true
  if (value === 'false' || value === '0') return false
  return null
}

const num = (value: unknown, fallback = 0): number => {
  if (value == null || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : Number.NaN
}

function requireString(value: unknown, label: string, max = 500): string {
  const text = str(value)
  if (!text) throw new TempOverseasHttpError(400, `請填寫${label}`)
  if (text.length > max) throw new TempOverseasHttpError(400, `${label}過長`)
  return text
}

function optionalString(value: unknown, label: string, max = 2000): string {
  const text = str(value)
  if (text.length > max) throw new TempOverseasHttpError(400, `${label}過長`)
  return text
}

function requireStringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TempOverseasHttpError(400, `請選擇${label}`)
  }
  const items = value.map((item) => str(item)).filter(Boolean)
  if (items.length === 0) throw new TempOverseasHttpError(400, `請選擇${label}`)
  return items
}

function optionalStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => str(item)).filter(Boolean)
}

function daysBetween(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00+08:00`)
  const b = Date.parse(`${end}T00:00:00+08:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) {
    throw new TempOverseasHttpError(400, '出國／回國日期不正確')
  }
  return Math.round((b - a) / 86_400_000) + 1
}

export function parseAndValidateTempOverseas(body: unknown): TempOverseasPayload {
  const raw = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  if (!raw) throw new TempOverseasHttpError(400, '請求格式錯誤')

  const application_identity_types = requireStringList(raw.application_identity_types, '申請身分')
  if (application_identity_types.length !== 1) {
    throw new TempOverseasHttpError(400, '申請身分須為單選')
  }
  const needsDisability = application_identity_types.some(
    (type) => type === '身心障礙學生' || type === '身心障礙人士子女',
  )
  let disability_level = optionalString(raw.disability_level, '身心障礙(級距)', 100)
  if (needsDisability) {
    disability_level = requireString(raw.disability_level, '身心障礙(級距)', 100)
  }
  const needsWeakAid = application_identity_types.includes(
    '獲教育部經濟與文化不利助學金補助之學生',
  )
  let weak_aid_level = optionalString(raw.weak_aid_level, '弱勢助學金補助級別', 100)
  if (needsWeakAid) {
    weak_aid_level = requireString(raw.weak_aid_level, '弱勢助學金補助級別', 100)
  }

  const needsSpecial =
    application_identity_types[0] === '其他因特殊情況需協助(註：需經學校審核通過)'
  let special_approving_unit = optionalString(raw.special_approving_unit, '通過單位名稱', 200)
  let special_proof: TempOverseasSpecialProof | null = null
  if (needsSpecial) {
    special_approving_unit = requireString(raw.special_approving_unit, '通過單位名稱', 200)
    const proofRaw =
      raw.special_proof && typeof raw.special_proof === 'object' && !Array.isArray(raw.special_proof)
        ? (raw.special_proof as Record<string, unknown>)
        : null
    if (!proofRaw) throw new TempOverseasHttpError(400, '請上傳單位通過證明文件')
    const name = requireString(proofRaw.name, '證明檔名', 200)
    const mime = requireString(proofRaw.mime, '證明檔案類型', 120)
    const data = requireString(proofRaw.data, '證明檔案內容', 2_500_000)
    special_proof = validateSpecialProof({ name, mime, data })
  }

  const has_applied_before = bool(raw.has_applied_before)
  if (has_applied_before == null) throw new TempOverseasHttpError(400, '請選擇是否曾經申請')

  const name = requireString(raw.name, '姓名', 100)
  const student_no = requireString(raw.student_no, '學號', 40).toUpperCase()
  const identity_number = requireString(raw.identity_number, '身分證字號', 20).toUpperCase()
  if (!IDENTITY_RE.test(identity_number)) {
    throw new TempOverseasHttpError(400, '身分證字號格式不正確')
  }
  const gender = requireString(raw.gender, '性別', 40)
  const division = requireString(raw.division, '部別', 40)
  const program_type = requireString(raw.program_type, '制別', 40)
  const grade = requireString(raw.grade, '年級', 40)
  const department_name = requireString(raw.department_name, '科系', 100)
  const phone = requireString(raw.phone, '連絡電話', 40)
  const line_id = requireString(raw.line_id, 'LINE ID', 80)
  const email = requireString(raw.email, 'EMAIL', 200).toLowerCase()
  if (!EMAIL_RE.test(email)) throw new TempOverseasHttpError(400, 'EMAIL 格式不正確')

  const bank_account_registered = bool(raw.bank_account_registered)
  if (bank_account_registered == null) {
    throw new TempOverseasHttpError(400, '請選擇是否已建置銀行帳號')
  }
  let bank_account_note = optionalString(raw.bank_account_note, '無法提供銀行帳號原因', 500)
  if (!bank_account_registered) {
    bank_account_note = requireString(raw.bank_account_note, '無法提供銀行帳號原因', 500)
  }

  const overseasGoalList = Array.isArray(raw.overseas_goals)
    ? raw.overseas_goals.map((item) => str(item)).filter(Boolean)
    : str(raw.overseas_goal)
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean)
  if (overseasGoalList.length === 0) {
    throw new TempOverseasHttpError(400, '請選擇目標(出國目的)')
  }
  if (overseasGoalList.length > 1) {
    throw new TempOverseasHttpError(400, '目標(出國目的)僅能單選')
  }
  const overseas_goal = overseasGoalList[0] || ''
  if (overseas_goal.length > 2000) {
    throw new TempOverseasHttpError(400, '目標(出國目的)過長')
  }
  const overseasGoalOther =
    '其他國際交流活動(學生以本校名義至國外進行上述以外之，其他國際交流活動)：(請詳述)'
  let international_activity_detail = optionalString(
    raw.international_activity_detail,
    '其他國際交流活動',
    2000,
  )
  if (overseasGoalList.includes(overseasGoalOther)) {
    international_activity_detail = requireString(
      raw.international_activity_detail,
      '其他國際交流活動詳述',
      2000,
    )
  }
  const departure_date = requireString(raw.departure_date, '預計出國時間', 20)
  const return_date = requireString(raw.return_date, '預計回國時間', 20)
  if (!DATE_RE.test(departure_date) || !DATE_RE.test(return_date)) {
    throw new TempOverseasHttpError(400, '日期格式須為 YYYY-MM-DD')
  }
  const computedDays = daysBetween(departure_date, return_date)
  const total_days = num(raw.total_days, computedDays)
  if (!Number.isFinite(total_days) || total_days <= 0) {
    throw new TempOverseasHttpError(400, '共計天數不正確')
  }

  const destination_country_city = requireString(raw.destination_country_city, '預計前往國家及城市', 200)
  const institution_name = requireString(raw.institution_name, '機構名稱', 200)
  const institution_address = optionalString(raw.institution_address, '機構地址', 300)
  const institution_url = optionalString(raw.institution_url, '機構網址', 500)
  if (institution_url && !/^https?:\/\/.+/i.test(institution_url)) {
    throw new TempOverseasHttpError(400, '機構網址須以 http:// 或 https:// 開頭')
  }

  const institution_allowance = bool(raw.institution_allowance)
  if (institution_allowance == null) {
    throw new TempOverseasHttpError(400, '請選擇是否提供津貼')
  }
  let allowance_detail = optionalString(raw.allowance_detail, '津貼說明', 2000)
  if (institution_allowance) {
    allowance_detail = requireString(raw.allowance_detail, '津貼說明', 2000)
  }

  const applied_other_funding = bool(raw.applied_other_funding)
  if (applied_other_funding == null) {
    throw new TempOverseasHttpError(400, '請選擇是否申請過其他計畫經費')
  }
  let other_funding_detail = optionalString(raw.other_funding_detail, '其他計畫經費說明', 2000)
  if (applied_other_funding) {
    other_funding_detail = requireString(raw.other_funding_detail, '其他計畫經費說明', 2000)
  }

  const requested_total = num(raw.requested_total)
  if (!Number.isFinite(requested_total) || requested_total < 0) {
    throw new TempOverseasHttpError(400, '希望補助總金額不正確')
  }
  const living_expense = num(raw.living_expense, 0)
  const outbound_flight = num(raw.outbound_flight, 0)
  const return_flight = num(raw.return_flight, 0)
  const conference_registration_fee = num(raw.conference_registration_fee, 0)
  for (const [label, value] of [
    ['生活費', living_expense],
    ['機票(去)費用', outbound_flight],
    ['機票(回)費用', return_flight],
    ['研討會報名費', conference_registration_fee],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      throw new TempOverseasHttpError(400, `${label}不正確`)
    }
  }

  const activity_plan = optionalString(raw.activity_plan, '活動規劃', 4000)
  const other_requested_items: Array<{ item_name: string; amount: number }> = []
  if (Array.isArray(raw.other_requested_items)) {
    for (const item of raw.other_requested_items) {
      if (!item || typeof item !== 'object') continue
      const row = item as Record<string, unknown>
      const item_name = str(row.item_name)
      const amount = num(row.amount)
      if (!item_name && (amount === 0 || !Number.isFinite(amount))) continue
      if (!item_name) throw new TempOverseasHttpError(400, '其他補助項目名稱未填')
      if (!Number.isFinite(amount) || amount < 0) {
        throw new TempOverseasHttpError(400, '其他補助項目金額不正確')
      }
      other_requested_items.push({ item_name, amount })
    }
  }

  const monthlyRaw =
    raw.monthly_plan && typeof raw.monthly_plan === 'object' && !Array.isArray(raw.monthly_plan)
      ? (raw.monthly_plan as Record<string, unknown>)
      : null
  if (!monthlyRaw) throw new TempOverseasHttpError(400, '請填寫月份執行規劃')
  const monthly_plan: Record<string, string> = {}
  for (const key of MONTH_KEYS) {
    const text = optionalString(monthlyRaw[key] ?? monthlyRaw[String(key)], `${key}月份規劃`, 2000)
    monthly_plan[key] = text || '無'
  }

  const student_confirmed = bool(raw.student_confirmed)
  if (student_confirmed !== true) {
    throw new TempOverseasHttpError(400, '請勾選申請學生確認條款')
  }
  const joined_overseas_line = bool(raw.joined_overseas_line)
  if (joined_overseas_line !== true) {
    throw new TempOverseasHttpError(400, '請確認已加入海外研修 LINE 社群')
  }

  return {
    application_identity_types,
    disability_level,
    weak_aid_level,
    special_approving_unit,
    special_proof,
    has_applied_before,
    other_applied_categories: (() => {
      const categories = optionalStringList(raw.other_applied_categories)
      if (categories.length < 2) {
        throw new TempOverseasHttpError(400, '請勾選兩項含以上申請類別')
      }
      if (!categories.includes('海外研修')) {
        throw new TempOverseasHttpError(400, '須包含海外研修')
      }
      return categories
    })(),
    name,
    student_no,
    identity_number,
    gender,
    division,
    program_type,
    grade,
    department_name,
    phone,
    line_id,
    email,
    bank_account_registered,
    bank_account_note,
    overseas_goal,
    international_activity_detail,
    departure_date,
    return_date,
    total_days,
    destination_country_city,
    institution_name,
    institution_address,
    institution_url,
    institution_allowance,
    allowance_detail,
    applied_other_funding,
    other_funding_detail,
    requested_total,
    living_expense,
    outbound_flight,
    return_flight,
    conference_registration_fee,
    activity_plan,
    other_requested_items,
    monthly_plan,
    student_confirmed: true,
    joined_overseas_line: true,
  }
}

async function hmacHex(pepper: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Domain-separated HMAC for stored client_ip_hash (audit / forensics). */
export async function hashIp(ip: string, pepper: string): Promise<string> {
  return hmacHex(pepper, `temp-overseas:ip-hash:${ip}`)
}

/** Domain-separated HMAC bucket id for rate-limit rows (no plaintext IP / student_no). */
export async function rateLimitBucketKey(
  pepper: string,
  kind: 'ingress-ip' | 'app-ip' | 'app-stu',
  value: string,
): Promise<string> {
  const digest = await hmacHex(pepper, `temp-overseas:rl:${kind}:${value || 'unknown'}`)
  return `${kind}:${digest.slice(0, 40)}`
}

export function serializeOtherItems(items: Array<{ item_name: string; amount: number }>): string {
  return items.map((item) => `${item.item_name}:${item.amount}`).join(';')
}

export function exportHeaders(): string[] {
  return [
    'id',
    'schema_version',
    'submitted_at',
    'updated_at',
    'application_identity_types',
    'disability_level',
    'weak_aid_level',
    'special_approving_unit',
    'special_proof_name',
    'special_proof_mime',
    'has_applied_before',
    'other_applied_categories',
    'name',
    'student_no',
    'identity_number',
    'gender',
    'division',
    'program_type',
    'grade',
    'department_name',
    'phone',
    'line_id',
    'email',
    'bank_account_registered',
    'bank_account_note',
    'overseas_goal',
    'international_activity_detail',
    'departure_date',
    'return_date',
    'total_days',
    'destination_country_city',
    'institution_name',
    'institution_address',
    'institution_url',
    'institution_allowance',
    'allowance_detail',
    'applied_other_funding',
    'other_funding_detail',
    'requested_total',
    'living_expense',
    'outbound_flight',
    'return_flight',
    'conference_registration_fee',
    'activity_plan',
    'other_requested_items',
    'other_requested_items_json',
    ...MONTH_KEYS.map((m) => `monthly_plan_${m}`),
    'student_confirmed',
    'joined_overseas_line',
  ]
}

/** Chinese labels for staff SurveyCake-style wide table (aligned with form / CSV codes). */
const LIST_LABELS: Record<string, string> = {
  id: '填答編號',
  schema_version: '表單版本',
  submitted_at: '填答時間',
  updated_at: '更新時間',
  application_identity_types: '申請身分',
  disability_level: '身心障礙(級距)',
  weak_aid_level: '獲教育部弱勢助學金補助級別',
  special_approving_unit: '通過單位名稱',
  special_proof_name: '單位通過證明檔名',
  special_proof_mime: '單位通過證明類型',
  has_applied_before: '曾經申請弘愛築夢助學金嗎',
  other_applied_categories: '必須至少提出兩項以上之申請',
  name: '姓名',
  student_no: '學號',
  identity_number: '身分證字號',
  gender: '性別',
  division: '部別',
  program_type: '制別',
  grade: '年級',
  department_name: '科系',
  phone: '連絡電話',
  line_id: 'LINE ID',
  email: 'EMAIL',
  bank_account_registered: '已於本校學生系統建置銀行或郵局帳號',
  bank_account_note: '無法提供銀行、郵局帳號原因',
  overseas_goal: '目標(出國目的)',
  international_activity_detail: '其他國際交流活動詳述',
  departure_date: '預計出國時間',
  return_date: '預計回國時間',
  total_days: '共計天數',
  destination_country_city: '預計前往國家及城市',
  institution_name: '預計前往學校或機構名稱',
  institution_address: '預計前往學校或機構地址',
  institution_url: '預計前往學校或機構網址',
  institution_allowance: '預計前往學校或機構是否提供津貼',
  allowance_detail: '請敘明提供那些津貼',
  applied_other_funding: '是否有申請過其他計畫經費補助',
  other_funding_detail: '請敘明申請過哪些計畫經費補助',
  requested_total: '希望補助總金額',
  living_expense: '生活費',
  outbound_flight: '機票(去)費用',
  return_flight: '機票(回)費用',
  conference_registration_fee: '參加研討會－報名費',
  activity_plan: '活動規劃',
  other_requested_items: '希望補助項目',
  other_requested_items_json: '希望補助項目(JSON)',
  student_confirmed: '已閱讀並同意申請學生確認條款',
  joined_overseas_line: '已加入海外研修 LINE 群',
  ...Object.fromEntries(MONTH_KEYS.map((m) => [`monthly_plan_${m}`, `${m}月規劃`])),
}

export type TempOverseasListColumn = { code: string; label: string }

export function listColumns(): TempOverseasListColumn[] {
  return exportHeaders().map((code) => ({
    code,
    label: LIST_LABELS[code] || code,
  }))
}

function cellToDisplay(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'object' && value !== null && 'numeric' in value) {
    return String((value as { numeric: number }).numeric)
  }
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (value === 'true') return '是'
  if (value === 'false') return '否'
  return String(value)
}

export type TempOverseasListItem = {
  id: string
  voided_at: string | null
  cells: Record<string, string>
}

/** Chinese header row — same labels as the admin wide table. */
export function exportDisplayHeaders(): string[] {
  return listColumns().map((column) => column.label)
}

/** Display cells in exportHeaders() order (是／否等與網頁一致). */
export function toExportDisplayRow(input: {
  id: string
  schema_version: string
  submitted_at: string
  updated_at: string
  payload: TempOverseasPayload
}): string[] {
  const values = toExportRow(input)
  return values.map((value) => cellToDisplay(value))
}

/** Flat display row for staff wide table (no proof file bytes). */
export function toListItem(input: {
  id: string
  schema_version: string
  submitted_at: string
  updated_at: string
  voided_at: string | null
  payload: TempOverseasPayload
}): TempOverseasListItem {
  const headers = exportHeaders()
  const values = toExportDisplayRow({
    id: input.id,
    schema_version: input.schema_version,
    submitted_at: input.submitted_at,
    updated_at: input.updated_at,
    payload: input.payload,
  })
  const cells: Record<string, string> = {}
  headers.forEach((code, index) => {
    cells[code] = values[index] ?? ''
  })
  return {
    id: input.id,
    voided_at: input.voided_at,
    cells,
  }
}

export function toExportRow(input: {
  id: string
  schema_version: string
  submitted_at: string
  updated_at: string
  payload: TempOverseasPayload
}): unknown[] {
  const p = input.payload
  return [
    input.id,
    input.schema_version,
    input.submitted_at,
    input.updated_at,
    p.application_identity_types.join('|'),
    p.disability_level,
    p.weak_aid_level,
    p.special_approving_unit || '',
    p.special_proof?.name || '',
    p.special_proof?.mime || '',
    p.has_applied_before ? 'true' : 'false',
    p.other_applied_categories.join('|'),
    p.name,
    p.student_no,
    p.identity_number,
    p.gender,
    p.division,
    p.program_type,
    p.grade,
    p.department_name,
    p.phone,
    p.line_id,
    p.email,
    p.bank_account_registered ? 'true' : 'false',
    p.bank_account_note,
    p.overseas_goal,
    p.international_activity_detail,
    p.departure_date,
    p.return_date,
    { numeric: p.total_days },
    p.destination_country_city,
    p.institution_name,
    p.institution_address,
    p.institution_url,
    p.institution_allowance ? 'true' : 'false',
    p.allowance_detail,
    p.applied_other_funding ? 'true' : 'false',
    p.other_funding_detail,
    { numeric: p.requested_total },
    { numeric: p.living_expense },
    { numeric: p.outbound_flight },
    { numeric: p.return_flight },
    { numeric: p.conference_registration_fee },
    p.activity_plan,
    serializeOtherItems(p.other_requested_items),
    JSON.stringify(p.other_requested_items),
    ...MONTH_KEYS.map((m) => p.monthly_plan[m] || ''),
    p.student_confirmed ? 'true' : 'false',
    p.joined_overseas_line ? 'true' : 'false',
  ]
}

async function touchRateLimit(
  db: D1Database,
  bucketKey: string,
  limit: number,
  windowMs: number,
) {
  const now = Date.now()
  const resetAt = now + windowMs
  const row = await db
    .prepare(
      `INSERT INTO temp_overseas_rate_limits (bucket_key, count, reset_at)
       VALUES (?1, 1, ?2)
       ON CONFLICT(bucket_key) DO UPDATE SET
         count = CASE
           WHEN temp_overseas_rate_limits.reset_at <= ?3 THEN 1
           ELSE temp_overseas_rate_limits.count + 1
         END,
         reset_at = CASE
           WHEN temp_overseas_rate_limits.reset_at <= ?3 THEN ?2
           ELSE temp_overseas_rate_limits.reset_at
         END
       RETURNING count`,
    )
    .bind(bucketKey, resetAt, now)
    .first<{ count: number }>()

  if (!row || row.count > limit) {
    throw new TempOverseasHttpError(429, '送出過於頻繁，請稍後再試')
  }
}

/** Cheap ingress IP throttle (before body decrypt). Uses HMAC bucket keys. */
export async function assertTempOverseasIpRateLimit(
  db: D1Database,
  pepper: string,
  ip: string,
) {
  const key = await rateLimitBucketKey(pepper, 'ingress-ip', ip)
  await touchRateLimit(db, key, 10, 60_000)
}

/**
 * Application-specific limits after ownership / payload validation.
 * Does NOT re-count the ingress IP bucket (FINAL-009).
 */
export async function assertTempOverseasAppRateLimit(
  db: D1Database,
  pepper: string,
  ip: string,
  studentNo: string,
) {
  const ipKey = await rateLimitBucketKey(pepper, 'app-ip', ip)
  const stuKey = await rateLimitBucketKey(pepper, 'app-stu', studentNo)
  await touchRateLimit(db, ipKey, 20, 60_000)
  await touchRateLimit(db, stuKey, 5, 3_600_000)
}

/** @deprecated use assertTempOverseasAppRateLimit */
export async function assertTempOverseasRateLimit(
  db: D1Database,
  pepper: string,
  ip: string,
  studentNo: string,
) {
  await assertTempOverseasAppRateLimit(db, pepper, ip, studentNo)
}

/** Max encrypted POST body (~3MB) — attachments are already capped near 1.5MB binary. */
export const TEMP_OVERSEAS_MAX_BODY_BYTES = 3_000_000

/**
 * Stream-read request body with hard byte cap (do not trust Content-Length alone).
 */
export async function readTempOverseasBodyLimited(request: Request): Promise<string> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase()
  if (!contentType.includes('application/json')) {
    throw new TempOverseasHttpError(415, 'Content-Type 須為 application/json')
  }
  const declared = Number(request.headers.get('content-length') || '0')
  if (Number.isFinite(declared) && declared > TEMP_OVERSEAS_MAX_BODY_BYTES) {
    throw new TempOverseasHttpError(413, '請求內容過大')
  }
  if (!request.body) {
    throw new TempOverseasHttpError(400, '請求格式錯誤')
  }

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > TEMP_OVERSEAS_MAX_BODY_BYTES) {
        await reader.cancel()
        throw new TempOverseasHttpError(413, '請求內容過大')
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof TempOverseasHttpError) throw error
    throw new TempOverseasHttpError(400, '請求格式錯誤')
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

/** Delete expired rate-limit rows (bounded). Safe for cron / submit path waitUntil. */
export async function cleanupExpiredRateLimits(db: D1Database, limit = 200): Promise<number> {
  const now = Date.now()
  const result = await db
    .prepare(
      `DELETE FROM temp_overseas_rate_limits
       WHERE bucket_key IN (
         SELECT bucket_key FROM temp_overseas_rate_limits
         WHERE reset_at <= ?1
         LIMIT ?2
       )`,
    )
    .bind(now, limit)
    .run()
  return result.meta?.changes ?? 0
}

const PROOF_MIME_ALLOW = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
])

function sanitizeProofFileName(name: string): string {
  const base = name.replace(/[/\\]/g, '_').replace(/[^\w.\u4e00-\u9fff()-]+/g, '_').trim()
  const clipped = base.slice(0, 120) || 'proof.bin'
  return clipped.replace(/^\.+/, 'proof')
}

function decodeBase64Strict(data: string): Uint8Array {
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(data) || data.length % 4 !== 0) {
    throw new TempOverseasHttpError(400, '證明檔案格式無效')
  }
  try {
    return Uint8Array.from(atob(data.replace(/\s+/g, '')), (c) => c.charCodeAt(0))
  } catch {
    throw new TempOverseasHttpError(400, '證明檔案格式無效')
  }
}

function detectProofKind(bytes: Uint8Array): 'pdf' | 'jpeg' | 'png' | 'gif' | 'webp' | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'pdf'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png'
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'gif'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

export function validateSpecialProof(input: {
  name: string
  mime: string
  data: string
}): TempOverseasSpecialProof {
  const mime = input.mime.trim().toLowerCase()
  if (!PROOF_MIME_ALLOW.has(mime)) {
    throw new TempOverseasHttpError(400, '證明檔僅接受 PDF／JPG／PNG／WEBP／GIF')
  }
  if (input.data.length > 2_200_000) {
    throw new TempOverseasHttpError(400, '證明檔案請小於 1.5MB')
  }
  const bytes = decodeBase64Strict(input.data)
  if (bytes.byteLength > 1_575_000) {
    throw new TempOverseasHttpError(400, '證明檔案請小於 1.5MB')
  }
  const kind = detectProofKind(bytes)
  if (!kind) throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  if (kind === 'pdf' && mime !== 'application/pdf') {
    throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  }
  if (kind === 'jpeg' && mime !== 'image/jpeg') {
    throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  }
  if (kind === 'png' && mime !== 'image/png') {
    throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  }
  if (kind === 'gif' && mime !== 'image/gif') {
    throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  }
  if (kind === 'webp' && mime !== 'image/webp') {
    throw new TempOverseasHttpError(400, '證明檔案內容與類型不符')
  }
  return {
    name: sanitizeProofFileName(input.name),
    mime,
    data: input.data.replace(/\s+/g, ''),
  }
}

export type TempOverseasPublicConfig = {
  open: boolean
  message: string
  closes_at: string | null
  crypto: null | {
    enc: 'v1'
    alg: 'RSA-OAEP-256+A256GCM'
    public_jwk: JsonWebKey
  }
}

export function getTempOverseasPublicConfig(
  env: {
    HK_TEMP_OVERSEAS_OPENS_AT?: string
    HK_TEMP_OVERSEAS_CLOSES_AT?: string
    HK_TEMP_OVERSEAS_CRYPTO_PRIVATE_JWK?: string
  },
  publicJwk: JsonWebKey | null,
): TempOverseasPublicConfig {
  const opensRaw = env.HK_TEMP_OVERSEAS_OPENS_AT?.trim()
  const closesAtRaw = env.HK_TEMP_OVERSEAS_CLOSES_AT?.trim() || null
  if ((opensRaw && parseGateTime(opensRaw) == null) || (closesAtRaw && parseGateTime(closesAtRaw) == null)) {
    return {
      open: false,
      message: '表單時程設定異常，暫不開放收件。',
      closes_at: closesAtRaw,
      crypto: null,
    }
  }
  const now = Date.now()
  const opensAt = parseGateTime(env.HK_TEMP_OVERSEAS_OPENS_AT)
  const closesAt = parseGateTime(env.HK_TEMP_OVERSEAS_CLOSES_AT)
  const cryptoCfg = publicJwk
    ? {
        enc: 'v1' as const,
        alg: 'RSA-OAEP-256+A256GCM' as const,
        public_jwk: publicJwk,
      }
    : null
  if (opensAt != null && now < opensAt) {
    return {
      open: false,
      message: '表單尚未開放填寫，請於公告時間再試。',
      closes_at: closesAtRaw,
      crypto: cryptoCfg,
    }
  }
  if (closesAt != null && now > closesAt) {
    return {
      open: false,
      message: '表單已截止收件，如有疑問請洽課指組分機 1506。',
      closes_at: closesAtRaw,
      crypto: cryptoCfg,
    }
  }
  return {
    open: true,
    message: '',
    closes_at: closesAtRaw,
    crypto: cryptoCfg,
  }
}

function parseGateTime(raw: string | undefined): number | null {
  const text = raw?.trim()
  if (!text) return null
  const ms = Date.parse(text)
  return Number.isFinite(ms) ? ms : null
}

/** Fail closed when a configured gate timestamp is present but unparseable. */
export function assertTempOverseasGateConfig(env: {
  HK_TEMP_OVERSEAS_OPENS_AT?: string
  HK_TEMP_OVERSEAS_CLOSES_AT?: string
}): void {
  for (const [label, raw] of [
    ['HK_TEMP_OVERSEAS_OPENS_AT', env.HK_TEMP_OVERSEAS_OPENS_AT],
    ['HK_TEMP_OVERSEAS_CLOSES_AT', env.HK_TEMP_OVERSEAS_CLOSES_AT],
  ] as const) {
    const text = raw?.trim()
    if (!text) continue
    if (parseGateTime(text) == null) {
      throw new TempOverseasHttpError(500, `臨時表單時程設定無效（${label}）`)
    }
  }
}

export function requireTempOverseasPepper(pepper: string | undefined): string {
  const value = pepper?.trim() || ''
  if (!value || value === 'temp-overseas-dev') {
    throw new TempOverseasHttpError(500, '臨時表單服務未設定')
  }
  return value
}

export function clientMeta(request: Request) {
  // Prefer Cloudflare edge IP only — do not trust client-controlled forwarding headers.
  return {
    ip: (request.headers.get('CF-Connecting-IP') || '').trim(),
    user_agent: (request.headers.get('User-Agent') || '').slice(0, 300),
  }
}

export const TEMP_OVERSEAS_TURNSTILE_ACTION = 'temp-overseas-submit'
const TURNSTILE_TOKEN_MIN = 20
const TURNSTILE_TOKEN_MAX = 2048
const TURNSTILE_VERIFY_TIMEOUT_MS = 8_000

export type TurnstileVerifyOptions = {
  expectedHostnames?: string[]
  expectedAction?: string
}

export async function verifyTurnstile(
  token: string,
  secret: string,
  ip: string,
  options: TurnstileVerifyOptions = {},
): Promise<boolean> {
  const trimmed = token.trim()
  if (
    trimmed.length < TURNSTILE_TOKEN_MIN ||
    trimmed.length > TURNSTILE_TOKEN_MAX ||
    !/^[A-Za-z0-9._~-]+$/.test(trimmed)
  ) {
    return false
  }

  const body = new URLSearchParams()
  body.set('secret', secret)
  body.set('response', trimmed)
  if (ip) body.set('remoteip', ip)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TURNSTILE_VERIFY_TIMEOUT_MS)
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: controller.signal,
    })
    const data = (await res.json().catch(() => null)) as {
      success?: boolean
      hostname?: string
      action?: string
      'error-codes'?: string[]
    } | null
    if (!data?.success) return false

    const expectedAction = options.expectedAction || TEMP_OVERSEAS_TURNSTILE_ACTION
    if (data.action && data.action !== expectedAction) return false

    const hosts = (options.expectedHostnames || []).map((h) => h.toLowerCase()).filter(Boolean)
    if (hosts.length > 0) {
      const hostname = (data.hostname || '').toLowerCase()
      if (!hostname || !hosts.includes(hostname)) return false
    }
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export function turnstileExpectedHostnames(env: {
  HK_STUDENT_APP_URL?: string
  HK_MANAGE_APP_URL?: string
  HK_TURNSTILE_EXPECTED_HOSTNAMES?: string
}): string[] {
  const fromEnv = (env.HK_TURNSTILE_EXPECTED_HOSTNAMES || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
  if (fromEnv.length > 0) return fromEnv

  const hosts: string[] = []
  for (const raw of [env.HK_STUDENT_APP_URL, env.HK_MANAGE_APP_URL]) {
    if (!raw?.trim()) continue
    try {
      hosts.push(new URL(raw).hostname.toLowerCase())
    } catch {
      // ignore
    }
  }
  return [...new Set(hosts)]
}

/** Strict boolean for admin APIs — rejects string/number coercion. */
export function requireStrictBoolean(value: unknown, label: string): boolean {
  if (typeof value === 'boolean') return value
  throw new TempOverseasHttpError(400, `${label}格式錯誤`)
}

/**
 * Worst-case encoded attachment storage estimate (binary → Base64 → JSON → AES-GCM).
 * D1 TEXT field practical limit is treated as ~1 MiB per docs caution; we keep payload under body cap.
 */
export function estimateEncryptedAttachmentStorageBytes(binaryBytes: number): number {
  const base64 = Math.ceil(binaryBytes / 3) * 4
  const jsonOverhead = 256
  const gcmTag = 16
  const envelopeOverhead = 128
  return base64 + jsonOverhead + gcmTag + envelopeOverhead
}
