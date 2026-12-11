import type { ReactNode } from 'react'

import type { TempOverseasInput } from '@/lib/validation/temp-overseas'

const EMPTY = '—'
const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function cell(value: unknown): string {
  const v = text(value)
  return v || EMPTY
}

function money(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return EMPTY
  return `${n.toLocaleString('zh-TW')} 元`
}

function yn(value: boolean | undefined): string {
  if (value === true) return '是'
  if (value === false) return '否'
  return EMPTY
}

function isoToYmd(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  return match ? `${match[1]}/${match[2]}/${match[3]}` : cell(iso)
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{value}</td>
    </tr>
  )
}

function Section({
  title,
  children,
  tableClassName = 'to-print-table',
}: {
  title: string
  children: ReactNode
  tableClassName?: string
}) {
  return (
    <section className="to-print-section">
      {/* caption keeps the section title with its table across page breaks */}
      <table className={tableClassName}>
        <caption className="to-print-caption">{title}</caption>
        <tbody>{children}</tbody>
      </table>
    </section>
  )
}

/** Fixed A4 print layout — plain tables only (no native form controls). */
export function TempOverseasPrintDocument({
  title,
  values,
}: {
  title: string
  values: TempOverseasInput
}) {
  const identity = values.application_identity_types?.[0] || ''
  const goal = values.overseas_goals?.[0] || ''
  const otherItems = values.other_requested_items || []
  const monthly = values.monthly_plan || emptyMonthly()

  return (
    <article className="temp-overseas-print-doc" aria-label="列印用申請表">
      <header className="to-print-header">
        <h1>{title}</h1>
      </header>

      <Section title="一、申請資格">
        <Row label="申請身分" value={cell(identity)} />
        {values.disability_level ? (
          <Row label="身心障礙級距" value={cell(values.disability_level)} />
        ) : null}
        {values.weak_aid_level ? (
          <Row label="弱勢助學金補助級別" value={cell(values.weak_aid_level)} />
        ) : null}
        {values.special_approving_unit ? (
          <Row label="特殊情況通過單位" value={cell(values.special_approving_unit)} />
        ) : null}
        {values.special_proof?.name ? (
          <Row label="證明文件" value={cell(values.special_proof.name)} />
        ) : null}
        <Row label="曾經申請弘愛築夢助學金" value={yn(values.has_applied_before)} />
        <Row
          label="申請類別（含海外研修）"
          value={cell((values.other_applied_categories || []).join('、'))}
        />
      </Section>

      <Section title="二、基本資料">
        <Row label="姓名" value={cell(values.name)} />
        <Row label="學號" value={cell(values.student_no)} />
        <Row label="身分證字號" value={cell(values.identity_number)} />
        <Row label="性別" value={cell(values.gender)} />
        <Row label="部別" value={cell(values.division)} />
        <Row label="制別" value={cell(values.program_type)} />
        <Row label="年級" value={cell(values.grade)} />
        <Row label="科系" value={cell(values.department_name)} />
        <Row label="連絡電話" value={cell(values.phone)} />
        <Row label="LINE ID" value={cell(values.line_id)} />
        <Row label="EMAIL" value={cell(values.email)} />
        <Row label="已建置銀行／郵局帳號" value={yn(values.bank_account_registered)} />
        {!values.bank_account_registered ? (
          <Row label="無法提供帳號原因" value={cell(values.bank_account_note)} />
        ) : null}
      </Section>

      <Section title="三、海外研修規劃">
        <Row label="目標（出國目的）" value={cell(goal)} />
        {values.international_activity_detail ? (
          <Row label="其他國際交流活動說明" value={cell(values.international_activity_detail)} />
        ) : null}
        <Row label="預計出國時間" value={isoToYmd(text(values.departure_date))} />
        <Row label="預計回國時間" value={isoToYmd(text(values.return_date))} />
        <Row
          label="共計天數"
          value={
            values.total_days && Number(values.total_days) > 0
              ? `${values.total_days} 天`
              : EMPTY
          }
        />
        <Row label="預計前往國家及城市" value={cell(values.destination_country_city)} />
        <Row label="機構名稱" value={cell(values.institution_name)} />
        <Row label="機構地址" value={cell(values.institution_address)} />
        <Row label="機構網址" value={cell(values.institution_url)} />
        <Row label="機構是否提供津貼" value={yn(values.institution_allowance)} />
        {values.institution_allowance ? (
          <Row label="津貼內容" value={cell(values.allowance_detail)} />
        ) : null}
        <Row label="是否申請過其他計畫經費" value={yn(values.applied_other_funding)} />
        {values.applied_other_funding ? (
          <Row label="其他計畫經費說明" value={cell(values.other_funding_detail)} />
        ) : null}
      </Section>

      <Section title="四、補助經費與活動規劃">
        <Row label="希望補助總金額" value={money(values.requested_total)} />
        <Row label="生活費" value={money(values.living_expense)} />
        <Row label="機票（去程）" value={money(values.outbound_flight)} />
        <Row label="機票（回程）" value={money(values.return_flight)} />
        <Row label="參加研討會－報名費" value={money(values.conference_registration_fee)} />
        <Row label="活動規劃" value={cell(values.activity_plan)} />
        {otherItems.length > 0 ? (
          <Row
            label="其他希望補助項目"
            value={otherItems
              .map((item) => `${cell(item.item_name)} ${money(item.amount)}`)
              .join('；')}
          />
        ) : (
          <Row label="其他希望補助項目" value={EMPTY} />
        )}
      </Section>

      <Section title="五、月份執行規劃" tableClassName="to-print-table to-print-monthly">
        {MONTHS.map((month) => (
          <tr key={month}>
            <th scope="row">{month} 月份</th>
            <td>{cell(monthly[month]) === EMPTY ? '無' : cell(monthly[month])}</td>
          </tr>
        ))}
      </Section>

      <section className="to-print-section to-print-section-sign">
        <table className="to-print-table">
          <caption className="to-print-caption">六、申請學生與系輔導老師確認</caption>
          <tbody>
            <Row
              label="確認事項"
              value={
                values.student_confirmed
                  ? '已閱讀並同意確認事項'
                  : '（尚未勾選）'
              }
            />
            <Row
              label="海外研修 LINE 社群"
              value={values.joined_overseas_line ? '已加入' : '（尚未勾選）'}
            />
          </tbody>
        </table>
        {/* Student → counselor signature block: keep as one unbreakable unit */}
        <div className="to-print-sign-keep">
          <table className="to-print-sign-table">
            <colgroup>
              <col className="sign-label" />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <th scope="row">申請學生簽名：</th>
                <td className="to-print-sign-space" aria-hidden />
              </tr>
              <tr>
                <th scope="row">系輔導老師確認：</th>
                <td>
                  <ul>
                    <li>□ 1. 已檢視學生規劃確實可行。</li>
                    <li>□ 2. 學生規劃執行期間填寫正確。</li>
                    <li>□ 3. 學生各項補助金額加總正確。</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th scope="row">系輔導老師意見：</th>
                <td className="to-print-sign-space" aria-hidden />
              </tr>
              <tr>
                <th scope="row">系輔導老師簽名：</th>
                <td className="to-print-sign-space" aria-hidden />
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </article>
  )
}

function emptyMonthly(): TempOverseasInput['monthly_plan'] {
  return Object.fromEntries(MONTHS.map((m) => [m, ''])) as TempOverseasInput['monthly_plan']
}
