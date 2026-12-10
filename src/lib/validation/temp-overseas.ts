import { z } from 'zod'

import { emailSchema, identityNumberSchema, phoneSchema, studentNoSchema } from './schemas'

const moneySchema = z.coerce.number().finite().min(0, '金額不可為負')

const monthPlanSchema = z.object({
  '1': z.string().trim().max(2000),
  '2': z.string().trim().max(2000),
  '3': z.string().trim().max(2000),
  '4': z.string().trim().max(2000),
  '5': z.string().trim().max(2000),
  '6': z.string().trim().max(2000),
  '7': z.string().trim().max(2000),
  '8': z.string().trim().max(2000),
  '9': z.string().trim().max(2000),
  '10': z.string().trim().max(2000),
  '11': z.string().trim().max(2000),
  '12': z.string().trim().max(2000),
})

export const tempOverseasSchema = z
  .object({
    application_identity_types: z
      .array(z.string().trim().min(1))
      .length(1, '請選擇申請身分（單選）'),
    disability_level: z.string().trim().max(100).optional().or(z.literal('')),
    weak_aid_level: z.string().trim().max(100).optional().or(z.literal('')),
    special_approving_unit: z.string().trim().max(200).optional().or(z.literal('')),
    /** 前端暫存檔案；送出前轉成 special_proof */
    special_proof_file: z.any().optional(),
    special_proof: z
      .object({
        name: z.string().trim().min(1).max(200),
        mime: z.string().trim().min(1).max(120),
        data: z.string().trim().min(1),
      })
      .nullable()
      .optional(),
    has_applied_before: z.boolean({ message: '請選擇是否曾經申請' }),
    other_applied_categories: z
      .array(z.string().trim().min(1))
      .min(2, '請勾選兩項含以上申請類別')
      .refine((value) => value.includes('海外研修'), { message: '須包含海外研修' }),
    name: z.string().trim().min(1, '請輸入姓名').max(100),
    student_no: studentNoSchema,
    identity_number: identityNumberSchema,
    gender: z.string().trim().min(1, '請選擇性別'),
    division: z.string().trim().min(1, '請選擇部別'),
    program_type: z.string().trim().min(1, '請選擇制別'),
    grade: z.string().trim().min(1, '請選擇年級'),
    department_name: z.string().trim().min(1, '請選擇科系'),
    phone: phoneSchema,
    line_id: z.string().trim().min(1, '請輸入 LINE ID').max(80),
    email: emailSchema,
    bank_account_registered: z.boolean({ message: '請選擇是否已建置銀行帳號' }),
    bank_account_note: z.string().trim().max(500).optional().or(z.literal('')),
    overseas_goals: z
      .array(z.string().trim().min(1))
      .length(1, '請選擇出國目的（單選）'),
    international_activity_detail: z.string().trim().max(2000).optional().or(z.literal('')),
    departure_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, '請選擇出國日期'),
    return_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, '請選擇回國日期'),
    total_days: z.coerce.number().int().positive().optional(),
    destination_country_city: z.string().trim().min(1, '請填寫國家及城市').max(200),
    institution_name: z.string().trim().min(1, '請填寫機構名稱').max(200),
    institution_address: z.string().trim().max(300).optional().or(z.literal('')),
    institution_url: z
      .string()
      .trim()
      .max(500)
      .optional()
      .or(z.literal(''))
      .refine(
        (value) => !value || /^https?:\/\/.+/i.test(value),
        { message: '請輸入有效網址（需以 http:// 或 https:// 開頭）' },
      ),
    institution_allowance: z.boolean({ message: '請選擇是否提供津貼' }),
    allowance_detail: z.string().trim().max(2000).optional().or(z.literal('')),
    applied_other_funding: z.boolean({ message: '請選擇是否申請過其他經費' }),
    other_funding_detail: z.string().trim().max(2000).optional().or(z.literal('')),
    requested_total: moneySchema,
    living_expense: moneySchema,
    outbound_flight: moneySchema,
    return_flight: moneySchema,
    conference_registration_fee: moneySchema,
    activity_plan: z.string().trim().max(4000).optional().or(z.literal('')),
    other_requested_items: z.array(
      z.object({
        item_name: z.string().trim().min(1, '請填項目名稱'),
        amount: moneySchema,
      }),
    ),
    monthly_plan: monthPlanSchema,
    student_confirmed: z
      .boolean()
      .refine((value) => value === true, { message: '請勾選確認條款' }),
    joined_overseas_line: z
      .boolean()
      .refine((value) => value === true, { message: '請確認已加入海外研修 LINE 社群' }),
    turnstile_token: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (needsDisabilityLevel(value.application_identity_types) && !value.disability_level?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['disability_level'],
        message: '請選擇身心障礙級距',
      })
    }
    if (needsWeakAidLevel(value.application_identity_types) && !value.weak_aid_level?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['weak_aid_level'],
        message: '請選擇弱勢助學金補助級別',
      })
    }
    if (needsOverseasGoalOtherDetail(value.overseas_goals) && !value.international_activity_detail?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['international_activity_detail'],
        message: '請詳述其他國際交流活動',
      })
    }
    if (needsSpecialProof(value.application_identity_types)) {
      if (!value.special_approving_unit?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['special_approving_unit'],
          message: '請填寫通過單位名稱',
        })
      }
      const fileList = value.special_proof_file as FileList | File | undefined
      const hasFile =
        (typeof FileList !== 'undefined' &&
          fileList instanceof FileList &&
          fileList.length > 0) ||
        (typeof File !== 'undefined' && fileList instanceof File) ||
        Boolean(value.special_proof?.data)
      if (!hasFile) {
        ctx.addIssue({
          code: 'custom',
          path: ['special_proof_file'],
          message: '請上傳單位通過證明文件',
        })
      }
    }
    if (!value.bank_account_registered && !value.bank_account_note?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['bank_account_note'],
        message: '請說明無法提供銀行帳號原因',
      })
    }
    if (value.institution_allowance && !value.allowance_detail?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['allowance_detail'], message: '請敘明津貼內容' })
    }
    if (value.applied_other_funding && !value.other_funding_detail?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['other_funding_detail'],
        message: '請敘明其他計畫經費',
      })
    }
    const start = Date.parse(`${value.departure_date}T00:00:00+08:00`)
    const end = Date.parse(`${value.return_date}T00:00:00+08:00`)
    if (Number.isFinite(start) && Number.isFinite(end) && end < start) {
      ctx.addIssue({ code: 'custom', path: ['return_date'], message: '回國日期不可早於出國日期' })
    }
  })

export type TempOverseasInput = z.infer<typeof tempOverseasSchema>

export const OVERSEAS_PLAN_DOC_URL =
  'https://docs.google.com/document/d/1_OomUl3rfx6Lr2gfe9hy6_rumPRnZEw5/edit'

export const TEMP_OVERSEAS_DOWNLOADS = [
  { file: '0.自我檢核表.pdf', label: '0. 自我檢核表' },
  { file: '1.海外研修切結書.pdf', label: '1. 海外研修切結書' },
  { file: '2.海外活動家長同意書.pdf', label: '2. 海外活動家長同意書' },
  {
    file: '3.海外活動計畫書.docx',
    label: '3. 海外活動計畫書',
    href: OVERSEAS_PLAN_DOC_URL,
  },
  { file: '4.海外研修學習紀錄表.docx', label: '4. 海外研修學習紀錄表' },
  {
    file: '10.因公出國人員搭乘外國籍航空公司班機申請書.pdf',
    label: '10. 因公出國人員搭乘外國籍航空公司班機申請書',
  },
] as const

/** 申請身分（對齊正式資格清單） */
export const IDENTITY_TYPE_OPTIONS = [
  '低收入戶',
  '中低收入戶',
  '身心障礙學生',
  '身心障礙人士子女',
  '特殊境遇家庭子女或孫子女',
  '獲教育部經濟與文化不利助學金補助之學生',
  '原住民學生',
  '懷孕、分娩之學生',
  '撫育三歲以下子女之學生',
  '家庭突遭變故經學校審核通過者',
  '其他因特殊情況需協助(註：需經學校審核通過)',
] as const

export const DISABILITY_IDENTITY_OPTIONS = ['身心障礙學生', '身心障礙人士子女'] as const

export const DISABILITY_LEVEL_OPTIONS = ['極重度/重度', '中度', '輕度'] as const

export function needsDisabilityLevel(types: string[] | undefined): boolean {
  return (types || []).some((type) =>
    (DISABILITY_IDENTITY_OPTIONS as readonly string[]).includes(type),
  )
}

export const WEAK_AID_IDENTITY = '獲教育部經濟與文化不利助學金補助之學生' as const

export const WEAK_AID_LEVEL_OPTIONS = [
  '第一級：30萬以下',
  '第二級：超過30萬～40萬以下',
  '第三級：超過40萬～50萬以下',
  '第四級：超過50萬～60萬以下',
  '第五級：超過60萬～70萬以下',
  '第六級：超過70萬～90萬以下',
] as const

export function needsWeakAidLevel(types: string[] | undefined): boolean {
  return (types || []).includes(WEAK_AID_IDENTITY)
}

export const SPECIAL_OTHER_IDENTITY =
  '其他因特殊情況需協助(註：需經學校審核通過)' as const

export function needsSpecialProof(types: string[] | undefined): boolean {
  return (types || []).includes(SPECIAL_OTHER_IDENTITY)
}

export const SPECIAL_PROOF_MAX_BYTES = 1.5 * 1024 * 1024

export const OVERSEAS_GOAL_OPTIONS = [
  '國外研修(赴國外大專校院修讀學分)',
  '國外研習(赴國外機構進行研習課程，取得研習證書)',
  '國外見(實)習(赴國外機構進行見(實)習)',
  '國際會議(學生以本校名義出席國際知名學會之年會或學術會議，並發表論文或作品)',
  '國際競賽(學生以本校名義參加國際性競賽活動)',
  '其他國際交流活動(學生以本校名義至國外進行上述以外之，其他國際交流活動)：(請詳述)',
] as const

export const OVERSEAS_GOAL_OTHER = OVERSEAS_GOAL_OPTIONS[5]

export function needsOverseasGoalOtherDetail(goals: string[] | undefined): boolean {
  return (goals || []).includes(OVERSEAS_GOAL_OTHER)
}

export const DIVISION_OPTIONS = ['日間部', '進修部'] as const

export const PROGRAM_TYPE_OPTIONS = [
  '二專',
  '五專',
  '四技',
  '二技',
  '在職專班',
  '研究所',
] as const

export const GRADE_OPTIONS = [
  '一年級',
  '二年級',
  '三年級',
  '四年級',
  '五年級',
  '延畢生',
] as const

export const DEPARTMENT_OPTIONS = [
  '護理系(所)',
  '護理科',
  '學士後護理',
  '物治系',
  '營養系',
  '動保系',
  '語聽系',
  '老福系',
  '健管系',
  '食科系',
  '餐旅系',
  '妝品系',
  '美髮系',
  '幼保系',
  '文化設計系',
  '運休系',
  '國英系',
  '多遊系',
  '環安系',
  '智科系',
  '醫材系',
] as const

/** 與正式系統九大項目一致（docs/MASTER-REQUIREMENTS.md §6） */
export const CATEGORY_OPTIONS = [
  '課業學習',
  '專業證照',
  '就業增能',
  '校外競賽',
  '外語檢定',
  '共通職能',
  '跨域學習',
  '海外研修',
  '其他',
] as const
