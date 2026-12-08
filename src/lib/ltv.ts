// [0066] LTV report (app 050) — lớp dữ liệu + công thức, dùng cho trang /ltv.
// Đọc qua RPC security-definer (migration 0066), RLS + RPC tự chặn chỉ ua_manager + admin.
// Công thức giữ ĐÚNG như tool local (LTV Report/app.py + index.html) để số khớp bản local:
//   - metric total = quảng cáo + mua(sau phí Play); ad = chỉ quảng cáo; iap = chỉ mua(sau phí).
//   - week/compare dùng cộng dồn cum_ad + cum_purchase (cum_purchase = cum_rev - cum_ad).
//   - contrib dùng doanh thu NGÀY: mua = totalRevenue - totalAdRevenue (nhất quán view 1/2; sửa bug đếm trùng của app.py).
import { supabase } from './supabase'

export const LTV_APP_CODE = '050'
export type Metric = 'total' | 'ad' | 'iap'

export type LtvWeekMeta = { week_start: string; max_age: number; new_users: number }
export type LtvCountryMeta = {
  code: string; name: string; new_users: number; paid: number; cost: number; rev: number; profit: number
}
export type LtvMeta = {
  app_code: string
  weeks: LtvWeekMeta[]
  countries: LtvCountryMeta[]
  ga4_to: string | null
  spend: Record<string, [string, string]>
  last_run: string | null
}
export type LtvRow = {
  week_start: string; country_code: string; country_name: string | null; age: number
  new_users: number | null; cost: number | null; paid_installs: number | null
  cum_ad: number | null; cum_purchase: number | null
}
export type LtvWeekStatRow = {
  week_start: string; max_age: number; new_users: number | null; cost: number | null
  paid_installs: number | null; cum_ad: number | null; cum_purchase: number | null
}
export type LtvContrib = { date: string | null; ages: { age: number; ad: number; rev: number }[]; spend_today: number }

const n = (v: unknown): number => (v == null ? 0 : Number(v))

// ---- RPC ----
export async function ltvMeta(app = LTV_APP_CODE): Promise<LtvMeta> {
  const { data, error } = await supabase.rpc('ltv_meta', { p_app_code: app })
  if (error) throw new Error(error.message)
  return data as LtvMeta
}
export async function ltvRows(
  opts: { app?: string; week?: string | null; countries?: string[] | null; ages?: number[] | null },
): Promise<LtvRow[]> {
  const { data, error } = await supabase.rpc('ltv_rows', {
    p_app_code: opts.app ?? LTV_APP_CODE,
    p_week: opts.week ?? null,
    p_countries: opts.countries ?? null,
    p_ages: opts.ages ?? null,
  })
  if (error) throw new Error(error.message)
  return (data ?? []) as LtvRow[]
}
export async function ltvWeekstats(country = 'ALL', app = LTV_APP_CODE): Promise<LtvWeekStatRow[]> {
  const { data, error } = await supabase.rpc('ltv_weekstats_rows', { p_app_code: app, p_country: country })
  if (error) throw new Error(error.message)
  return (data ?? []) as LtvWeekStatRow[]
}
export async function ltvContrib(date: string, app = LTV_APP_CODE): Promise<LtvContrib> {
  const { data, error } = await supabase.rpc('ltv_contrib_rows', { p_app_code: app, p_date: date })
  if (error) throw new Error(error.message)
  return data as LtvContrib
}

// ---- [0070] cohort theo NGÀY cài (shape y hệt ltvRows / ltvWeekstats; week_start mang chuỗi ngày) ----
export async function ltvDayRows(
  opts: { app?: string; day?: string | null; countries?: string[] | null; ages?: number[] | null },
): Promise<LtvRow[]> {
  const { data, error } = await supabase.rpc('ltv_day_rows', {
    p_app_code: opts.app ?? LTV_APP_CODE,
    p_day: opts.day ?? null,
    p_countries: opts.countries ?? null,
    p_ages: opts.ages ?? null,
  })
  if (error) throw new Error(error.message)
  return (data ?? []) as LtvRow[]
}
export async function ltvDaystats(country = 'ALL', app = LTV_APP_CODE): Promise<LtvWeekStatRow[]> {
  const { data, error } = await supabase.rpc('ltv_daystats_rows', { p_app_code: app, p_country: country })
  if (error) throw new Error(error.message)
  return (data ?? []) as LtvWeekStatRow[]
}

// ---- [0071] Bộ chỉ số AdMob toàn-app theo NGÀY lịch × nước (chỉ tab ngày) ----
// Khác bản chất cohort: đây là số AdMob của mọi user hoạt động trong ngày đó, không bóc theo ngày cài.
export type LtvAdmobRow = {
  country_code: string
  impressions: number; clicks: number; ad_requests: number; matched_requests: number; est_earnings: number
  ecpm: number | null; ctr: number | null; match_rate: number | null; show_rate: number | null
}
export async function ltvAdmobRows(day: string, countries: string[] | null, app = LTV_APP_CODE): Promise<LtvAdmobRow[]> {
  const { data, error } = await supabase.rpc('ltv_admob_rows', { p_app_code: app, p_day: day, p_countries: countries ?? null })
  if (error) throw new Error(error.message)
  return (data ?? []) as LtvAdmobRow[]
}

// ---- công thức doanh thu cộng dồn (week/compare) ----
export function revCum(metric: Metric, play: number, cumAd: number, cumPurchase: number): number {
  const p = Math.max(0, Math.min(1, play))
  if (metric === 'ad') return cumAd
  if (metric === 'iap') return cumPurchase * (1 - p)
  return cumAd + cumPurchase * (1 - p)
}
// ---- công thức doanh thu NGÀY (contrib) ----
// rev = GA4 totalRevenue = TỔNG (mua + quảng cáo); ad = totalAdRevenue. Phần MUA = rev - ad.
// (Sửa so với app.py local: app.py dùng ad + rev*(1-p) ⇒ ĐẾM TRÙNG quảng cáo. Ở đây dùng mua = rev - ad,
//  nhất quán với view 1/2 và đúng theo GA4 — xác nhận bởi ops 050.)
export function revDay(metric: Metric, play: number, ad: number, rev: number): number {
  const p = Math.max(0, Math.min(1, play))
  if (metric === 'ad') return ad
  const purchase = rev - ad
  if (metric === 'iap') return purchase * (1 - p)
  return ad + purchase * (1 - p)
}

export const SAMPLE_FULL = 500
export const SAMPLE_TREND = 200
export function sampleLabel(nu: number): 'đủ' | 'xu hướng' | 'quá nhỏ' {
  return nu >= SAMPLE_FULL ? 'đủ' : nu >= SAMPLE_TREND ? 'xu hướng' : 'quá nhỏ'
}

// ---- View 1: gom rows theo nước ----
export type CountrySeriesPoint = { age: number; ltv: number | null; ratio: number | null; iapGross: number }
export type CountryAgg = {
  code: string; name: string; new_users: number; paid: number; cost: number; cpi: number | null
  ltv_last: number | null; ratio_last: number | null; rev_last: number; iap_last: number; profit: number
  breakeven: number | null; sample: string; series: CountrySeriesPoint[]
}
/** Gom rows (một tuần) theo nước, đúng thứ tự `order` truyền vào. */
export function aggregateWeek(rows: LtvRow[], metric: Metric, play: number, order: string[]): CountryAgg[] {
  const by = new Map<string, { row0: LtvRow; series: CountrySeriesPoint[] }>()
  for (const r of rows) {
    let g = by.get(r.country_code)
    if (!g) { g = { row0: r, series: [] }; by.set(r.country_code, g) }
    const cpi = n(r.paid_installs) > 0 ? n(r.cost) / n(r.paid_installs) : null
    const rev = revCum(metric, play, n(r.cum_ad), n(r.cum_purchase))
    const ltv = n(r.new_users) > 0 ? rev / n(r.new_users) : null
    const ratio = ltv != null && cpi ? (ltv / cpi) * 100 : null
    g.series.push({ age: r.age, ltv, ratio, iapGross: n(r.cum_purchase) })
  }
  const out: CountryAgg[] = []
  for (const [code, g] of by) {
    const r0 = g.row0
    const nu = n(r0.new_users), cost = n(r0.cost), paid = n(r0.paid_installs)
    const cpi = paid > 0 ? cost / paid : null
    const series = g.series.sort((a, b) => a.age - b.age)
    const last = series[series.length - 1]
    const revLast = last && last.ltv != null ? last.ltv * nu : 0
    const be = series.find((p) => p.ratio != null && p.ratio >= 100)?.age ?? null
    out.push({
      code, name: r0.country_name ?? (code === 'ALL' ? 'Toàn app' : code), new_users: nu, paid, cost, cpi,
      ltv_last: last?.ltv ?? null, ratio_last: last?.ratio ?? null, rev_last: revLast,
      iap_last: last?.iapGross ?? 0, profit: revLast - cost, breakeven: be, sample: sampleLabel(nu), series,
    })
  }
  const byCode = new Map(out.map((o) => [o.code, o]))
  return order.map((c) => byCode.get(c)).filter((x): x is CountryAgg => !!x)
}

// ---- định dạng ----
export const F = {
  money(v: number | null | undefined): string {
    if (v == null) return '—'
    const a = Math.abs(v), fd = a < 1 ? 3 : a < 100 ? 2 : 0
    return (v < 0 ? '−' : '') + '$' + a.toLocaleString('en-US', { minimumFractionDigits: fd, maximumFractionDigits: fd })
  },
  int: (v: number | null | undefined): string => (v == null ? '—' : Math.round(v).toLocaleString('en-US')),
  pct: (v: number | null | undefined): string => (v == null ? '—' : Math.round(v) + '%'),
}
export const PALETTE = ['#2f6df0', '#d64545', '#1a9d6b', '#c77d12', '#8e44c9', '#0b8fa8', '#d6459f', '#3fa34d',
  '#e07b39', '#6a5acd', '#2aa198', '#b13636', '#9b59b6', '#16a085', '#e74c3c', '#2980b9', '#27ae60', '#f39c12']

export function weekLabel(start: string): { label: string; end: string } {
  const d = new Date(start + 'T00:00:00Z')
  const e = new Date(d.getTime() + 6 * 86400000)
  const fmt = (x: Date) => `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}`
  return { label: fmt(d), end: fmt(e) }
}
