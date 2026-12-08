// [0066] Trang "LTV report" (app 050 GBA Emulator) — port từ tool local LTV Report/index.html.
// Ba view đã chốt với chủ sản phẩm: (1) Hòa vốn theo quốc gia, (2) So sánh tuần cài, (3) Đóng góp theo cohort.
// Chỉ ua + ua_manager + admin thấy (gate ở App.tsx + RLS/RPC). Số liệu khớp bản local (xem src/lib/ltv.ts).
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueries } from '@tanstack/react-query'
import {
  F, PALETTE, LTV_APP_CODE, type Metric, type LtvRow, type LtvWeekStatRow, ltvMeta, ltvRows, ltvWeekstats, ltvContrib,
  ltvDayRows, ltvDaystats, ltvAdmobRows, type LtvAdmobRow, aggregateWeek, revCum, revDay, weekLabel,
} from '../lib/ltv'

type Tab = 'week' | 'day' | 'compare' | 'contrib'

// ---------------- biểu đồ đường (port lineChart) ----------------
type Pt = { x: number; y: number | null }
type Ser = { color: string; pts: Pt[] }
function LineChart({ series, ymax, xmax, breakeven, yfmt, xlabel, xticks, xtlabels }: {
  series: Ser[]; ymax: number; xmax: number; breakeven?: number | null
  yfmt: (v: number) => string; xlabel?: string; xticks?: number[]; xtlabels?: string[]
}) {
  const W = 560, Ht = 300, ml = 46, mr = 14, mt = 12, mb = 34, iw = W - ml - mr, ih = Ht - mt - mb
  const x = (v: number) => ml + iw * (v / (xmax || 1))
  const y = (v: number) => mt + ih * (1 - v / (ymax || 1))
  return (
    <svg viewBox={`0 0 ${W} ${Ht}`} width="100%">
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const v = (ymax * i) / 5
        return (
          <g key={i}>
            <line x1={ml} x2={W - mr} y1={y(v)} y2={y(v)} stroke="var(--ltv-grid)" />
            <text x={ml - 5} y={y(v) + 3} textAnchor="end">{yfmt(v)}</text>
          </g>
        )
      })}
      {breakeven && ymax >= breakeven ? (
        <g>
          <line x1={ml} x2={W - mr} y1={y(breakeven)} y2={y(breakeven)} stroke="var(--ltv-bad)" strokeDasharray="5 4" />
          <text x={W - mr} y={y(breakeven) - 4} textAnchor="end" fill="var(--ltv-bad)">hòa vốn 100%</text>
        </g>
      ) : null}
      {(xticks ?? []).map((t, i) => (
        <text key={t} x={x(t)} y={Ht - 12} textAnchor="middle">{xtlabels ? xtlabels[i] : t}</text>
      ))}
      {xlabel ? <text x={ml + iw / 2} y={Ht - 1} textAnchor="middle">{xlabel}</text> : null}
      {series.map((ser, si) => {
        const pts = ser.pts.filter((p) => p.y != null) as { x: number; y: number }[]
        if (!pts.length) return null
        const d = pts.map((p, i) => (i ? 'L' : 'M') + x(p.x).toFixed(1) + ' ' + y(p.y).toFixed(1)).join(' ')
        const l = pts[pts.length - 1]
        return (
          <g key={si}>
            <path d={d} fill="none" stroke={ser.color} strokeWidth={2} />
            <circle cx={x(l.x)} cy={y(l.y)} r={2.6} fill={ser.color} />
          </g>
        )
      })}
    </svg>
  )
}

function Legend({ items, hidden, onToggle }: {
  items: { key: string; name: string; color: string }[]; hidden: Set<string>; onToggle: (k: string) => void
}) {
  return (
    <div className="ltv-legend">
      {items.map((it) => (
        <span key={it.key} className={hidden.has(it.key) ? 'off' : ''} onClick={() => onToggle(it.key)}>
          <i style={{ background: it.color }} />{it.name}
        </span>
      ))}
    </div>
  )
}

const ratioClass = (r: number | null | undefined) => (r == null ? '' : r >= 100 ? 'pos' : r >= 80 ? 'mid' : 'neg')
function RatioPill({ r }: { r: number | null }) {
  if (r == null) return <span>—</span>
  return <span className={`ltv-pill ${r >= 100 ? 'g' : r >= 80 ? 'm' : 'b'}`}>{F.pct(r)}</span>
}
const metricLabel = (m: Metric) => (m === 'ad' ? 'Quảng cáo' : m === 'iap' ? 'Mua (IAP)' : 'Tổng (QC+mua)')

// ================================================================= TRANG
export default function LtvReport() {
  const [tab, setTab] = useState<Tab>('week')
  const [metric, setMetric] = useState<Metric>('total')
  const [playPct, setPlayPct] = useState(28)
  const play = playPct / 100

  const meta = useQuery({ queryKey: ['ltv', 'meta'], queryFn: () => ltvMeta(LTV_APP_CODE) })

  // bộ chọn quốc gia (dùng chung view 1 + 2)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [sortKey, setSortKey] = useState<'new_users' | 'cost' | 'rev' | 'profit'>('new_users')
  const [search, setSearch] = useState('')
  const [rsideCollapsed, setRsideCollapsed] = useState(false)
  // view1
  const [week, setWeek] = useState<string>('')
  const [wkCollapsed, setWkCollapsed] = useState(false)
  const [v1hidden, setV1hidden] = useState<Set<string>>(new Set())
  // view "day" (cohort theo NGÀY cài) — dùng lại BreakevenView như view1
  const [day, setDay] = useState<string>('')
  const [dayCollapsed, setDayCollapsed] = useState(false)
  const [vDhidden, setVDhidden] = useState<Set<string>>(new Set())
  // view2
  const [ages, setAges] = useState<Set<number>>(new Set([7, 30]))
  const [v2hidden, setV2hidden] = useState<Set<string>>(new Set())
  // view3
  const [date, setDate] = useState<string>('')

  // khởi tạo mặc định khi có meta
  useMemo(() => {
    if (!meta.data) return
    if (!week) {
      const def = meta.data.weeks.find((w) => w.max_age >= 80) ?? meta.data.weeks[meta.data.weeks.length - 1]
      if (def) setWeek(def.week_start)
    }
    if (!date && meta.data.ga4_to) setDate(meta.data.ga4_to)
    if (picked.size === 0 && meta.data.countries.length) {
      setPicked(new Set(['ALL', ...meta.data.countries.slice(0, 6).map((c) => c.code)]))
    }
  }, [meta.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const sortVal = (c: { new_users: number; cost: number; rev: number; profit: number }) => c[sortKey] || 0
  const orderedPicked = useMemo(() => {
    if (!meta.data) return []
    const arr = meta.data.countries.filter((c) => picked.has(c.code)).sort((a, b) => sortVal(b) - sortVal(a)).map((c) => c.code)
    return (picked.has('ALL') ? ['ALL'] : []).concat(arr)
  }, [meta.data, picked, sortKey])

  if (meta.isLoading) return <div className="ltv-root"><div className="ltv-card">Đang tải…</div></div>
  if (meta.error) return <div className="ltv-root"><div className="ltv-card">Lỗi: {(meta.error as Error).message}</div></div>
  const M = meta.data!
  const sp = M.spend.adjust_direct ?? M.spend.bdash_adjust ?? ['?', '?']

  const togglePick = (code: string) => {
    const s = new Set(picked)
    s.has(code) ? s.delete(code) : s.add(code)
    setPicked(s)
  }

  return (
    <div className="ltv-root">
      <LtvStyle />
      <header className="ltv-header">
        <h1>LTV Report — 050 GBA Emulator</h1>
        <span className="ltv-fresh">
          GA4 tới {M.ga4_to ?? '—'} · chi tiêu theo nước {sp[0]}→{sp[1]}<br />
          cập nhật lần cuối {M.last_run ? new Date(M.last_run).toLocaleString('vi') : '—'} · 2 ngày gần nhất còn nhích
        </span>
      </header>

      <nav className="ltv-tabs">
        {([['week', 'Hòa vốn theo quốc gia'], ['day', 'Hòa vốn theo ngày cài'], ['compare', 'So sánh tuần cài'], ['contrib', 'Đóng góp theo cohort']] as [Tab, string][])
          .map(([t, lbl]) => (
            <div key={t} className={`ltv-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{lbl}</div>
          ))}
      </nav>

      <div className="ltv-bar">
        {tab === 'compare' && (
          <div className="ltv-fld">
            <label>Mốc tuổi so sánh</label>
            <div className="ltv-seg">
              {[1, 7, 15, 30, 45, 60, 90].map((a) => (
                <button key={a} className={ages.has(a) ? 'on' : ''} onClick={() => {
                  const s = new Set(ages)
                  if (s.has(a)) { if (s.size > 1) s.delete(a) } else s.add(a)
                  setAges(s)
                }}>D{a}</button>
              ))}
            </div>
          </div>
        )}
        {tab === 'contrib' && (
          <div className="ltv-fld">
            <label>Ngày (event)</label>
            <input type="date" value={date} max={M.ga4_to ?? undefined} onChange={(e) => setDate(e.target.value)} />
          </div>
        )}
        <div className="ltv-fld">
          <label>Chỉ số doanh thu</label>
          <div className="ltv-seg">
            {([['total', 'Tổng'], ['ad', 'Quảng cáo'], ['iap', 'Mua (IAP)']] as [Metric, string][]).map(([v, l]) => (
              <button key={v} className={metric === v ? 'on' : ''} onClick={() => { setMetric(v); setV1hidden(new Set()); setVDhidden(new Set()) }}>{l}</button>
            ))}
          </div>
        </div>
        <div className="ltv-fld">
          <label>Phí Play trên IAP (%)</label>
          <input type="number" min={0} max={100} step={1} value={playPct} style={{ width: 84 }}
            onChange={(e) => setPlayPct(Number(e.target.value) || 0)} />
        </div>
      </div>

      <div className="ltv-cols">
        <div className="ltv-wrap">
          {tab === 'week' && (
            <BreakevenView cfg={WEEK_CFG} cohort={week} setCohort={setWeek} metric={metric} play={play}
              order={orderedPicked} collapsed={wkCollapsed} setCollapsed={setWkCollapsed}
              hidden={v1hidden} setHidden={setV1hidden} />
          )}
          {tab === 'day' && (
            <BreakevenView cfg={DAY_CFG} cohort={day} setCohort={setDay} metric={metric} play={play}
              order={orderedPicked} collapsed={dayCollapsed} setCollapsed={setDayCollapsed}
              hidden={vDhidden} setHidden={setVDhidden} />
          )}
          {tab === 'compare' && (
            <CompareView metric={metric} play={play} order={orderedPicked} ages={[...ages].sort((a, b) => a - b)}
              v2hidden={v2hidden} setV2hidden={setV2hidden} />
          )}
          {tab === 'contrib' && <ContribView date={date} metric={metric} play={play} />}
        </div>

        {(tab === 'week' || tab === 'day' || tab === 'compare') && (
          <aside className={`ltv-rside ${rsideCollapsed ? 'collapsed' : ''}`}>
            <div className="ltv-rside-head">
              <button className="ltv-rtog" onClick={() => setRsideCollapsed((v) => !v)} title="Thu/mở">⟩</button>
              <span className="ltv-rside-title">Quốc gia</span>
              <span className="ltv-rside-count">{picked.size} chọn</span>
            </div>
            <div className="ltv-rside-body">
              <input type="search" placeholder="Tìm quốc gia…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select value={sortKey} onChange={(e) => setSortKey(e.target.value as typeof sortKey)}>
                <option value="new_users">Sắp xếp: Số user của tệp</option>
                <option value="cost">Sắp xếp: Chi tiêu</option>
                <option value="rev">Sắp xếp: Doanh thu</option>
                <option value="profit">Sắp xếp: Lợi nhuận</option>
              </select>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="ltv-linkbtn" onClick={() =>
                  setPicked(new Set(['ALL', ...[...M.countries].sort((a, b) => sortVal(b) - sortVal(a)).slice(0, 8).map((c) => c.code)]))}>Top 8</button>
                <button className="ltv-linkbtn" onClick={() => setPicked(new Set())}>Bỏ hết</button>
              </div>
              <div className="ltv-picklist">
                {!search.trim() && (
                  <label className="ltv-citem pin">
                    <input type="checkbox" checked={picked.has('ALL')} onChange={() => togglePick('ALL')} /> Toàn app <span className="cv">tất cả</span>
                  </label>
                )}
                {M.countries
                  .filter((c) => !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase()))
                  .sort((a, b) => sortVal(b) - sortVal(a))
                  .map((c) => (
                    <label key={c.code} className="ltv-citem">
                      <input type="checkbox" checked={picked.has(c.code)} onChange={() => togglePick(c.code)} /> {c.name}
                      <span className="cv">{sortKey === 'new_users' ? F.int(c.new_users) : F.money(c[sortKey])}</span>
                    </label>
                  ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}

// --------- cohort config (week vs day) — UI/UX giống hệt, chỉ khác cách gom cohort ---------
function dayLabel(d: string): string {
  const x = new Date(d + 'T00:00:00Z')
  return `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}`
}
type CohortCfg = {
  kind: 'week' | 'day'
  noun: string            // 'tuần' | 'ngày'
  nounCap: string         // 'Tuần' | 'Ngày'
  rowsKey: string         // react-query key
  statsKey: string        // react-query key (phải khác nhau để cache riêng)
  fetchRows: (cohort: string, order: string[]) => Promise<LtvRow[]>
  fetchStats: (country: string) => Promise<LtvWeekStatRow[]>
  disp: (start: string) => string   // nhãn hiển thị của một cohort
}
const WEEK_CFG: CohortCfg = {
  kind: 'week', noun: 'tuần', nounCap: 'Tuần', rowsKey: 'week', statsKey: 'weekstats',
  fetchRows: (c, order) => ltvRows({ week: c, countries: order }),
  fetchStats: (ctry) => ltvWeekstats(ctry),
  disp: (s) => { const w = weekLabel(s); return `${w.label}–${w.end}` },
}
const DAY_CFG: CohortCfg = {
  kind: 'day', noun: 'ngày', nounCap: 'Ngày', rowsKey: 'day', statsKey: 'daystats',
  fetchRows: (c, order) => ltvDayRows({ day: c, countries: order }),
  fetchStats: (ctry) => ltvDaystats(ctry),
  disp: (s) => dayLabel(s),
}

// ---------------- VIEW 1 + tab "ngày" (chung BreakevenView) ----------------
function BreakevenView({ cfg, cohort, setCohort, metric, play, order, collapsed, setCollapsed, hidden, setHidden }: {
  cfg: CohortCfg; cohort: string; setCohort: (s: string) => void
  metric: Metric; play: number; order: string[]; collapsed: boolean; setCollapsed: (f: boolean) => void
  hidden: Set<string>; setHidden: (s: Set<string>) => void
}) {
  const rowsQ = useQuery({
    queryKey: ['ltv', cfg.rowsKey, cohort, order.join(',')],
    queryFn: () => cfg.fetchRows(cohort, order), enabled: !!cohort && order.length > 0,
  })
  const statsQ = useQuery({ queryKey: ['ltv', cfg.statsKey], queryFn: () => cfg.fetchStats('ALL') })
  // Rail (÷CPI cuối mỗi cohort): "Toàn app" được chọn ⇒ số Toàn app; KHÔNG chọn ⇒ TRUNG BÌNH các nước đang chọn.
  const showAll = order.includes('ALL')
  const selCountries = order.filter((c) => c !== 'ALL')
  const perCountryQ = useQueries({
    queries: selCountries.map((code) => ({
      queryKey: ['ltv', cfg.statsKey, code],
      queryFn: () => cfg.fetchStats(code),
      enabled: !showAll,
    })),
  })
  // [0071] Bộ chỉ số AdMob (eCPM/show/match/CTR) — CHỈ tab ngày; toàn-app theo ngày lịch, không chặn tải cả view.
  const admobQ = useQuery({
    queryKey: ['ltv', 'admob', cohort, order.join(',')],
    queryFn: () => ltvAdmobRows(cohort, order),
    enabled: cfg.kind === 'day' && !!cohort && order.length > 0,
  })
  // Cohort mặc định khi chưa chọn: cohort chín nhất (max_age≥80) gần nhất, nếu không thì cohort mới nhất.
  useEffect(() => {
    const ws = statsQ.data ?? []
    if (!cohort && ws.length) {
      const def = ws.find((w) => w.max_age >= 80) ?? ws[ws.length - 1]
      if (def) setCohort(def.week_start)
    }
  }, [statsQ.data, cohort]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!order.length) return <div className="ltv-card">Chọn ít nhất một quốc gia ở menu bên phải.</div>
  if (rowsQ.isLoading || statsQ.isLoading || (!showAll && perCountryQ.some((q) => q.isLoading)))
    return <div className="ltv-card">Đang tải…</div>
  if (rowsQ.error) return <div className="ltv-card">Lỗi: {(rowsQ.error as Error).message}</div>

  const C = aggregateWeek(rowsQ.data ?? [], metric, play, order)
  const maxAge = Math.max(0, ...C.flatMap((c) => c.series.map((p) => p.age)))
  const WS = statsQ.data ?? []
  const idx = WS.findIndex((w) => w.week_start === cohort)
  const colorOf = (code: string, i: number) => (code === 'ALL' ? '#1b2430' : PALETTE[i % PALETTE.length])
  const admobBy = new Map((admobQ.data ?? []).map((r) => [r.country_code, r] as const))
  const pctRate = (v: number | null | undefined, dp = 0) => (v == null ? '—' : (v * 100).toFixed(dp) + '%')

  const ratioOf = (r: LtvWeekStatRow): number | null => {
    const rev = revCum(metric, play, Number(r.cum_ad ?? 0), Number(r.cum_purchase ?? 0))
    const nu = Number(r.new_users ?? 0), cost = Number(r.cost ?? 0), paid = Number(r.paid_installs ?? 0)
    const cpi = paid ? cost / paid : null
    const ltv = nu ? rev / nu : null
    return ltv != null && cpi ? (ltv / cpi) * 100 : null
  }
  const perCountryByCohort = showAll ? [] : selCountries.map((_, i) => {
    const rows = (perCountryQ[i]?.data ?? []) as LtvWeekStatRow[]
    return new Map(rows.map((r) => [r.week_start, r]))
  })

  const rail = WS.map((w) => {
    const disp = cfg.disp(w.week_start)
    let ratio: number | null
    let users: number
    if (showAll) {
      ratio = ratioOf(w)
      users = Number(w.new_users ?? 0)
    } else {
      const rs: number[] = []
      let u = 0
      for (const m of perCountryByCohort) {
        const row = m.get(w.week_start)
        if (!row) continue
        u += Number(row.new_users ?? 0)
        const rr = ratioOf(row)
        if (rr != null) rs.push(rr)
      }
      ratio = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null
      users = u
    }
    const cl = ratio == null ? 'x' : ratio >= 100 ? 'g' : ratio >= 80 ? 'm' : 'b'
    return { week_start: w.week_start, max_age: w.max_age, users, ratio, cl, disp }
  })

  const R: [string, (c: (typeof C)[number]) => React.ReactNode][] = [
    ['CPI', (c) => F.money(c.cpi)],
    ['Ngày hòa vốn', (c) => (c.breakeven != null ? 'D' + c.breakeven : <span className="s-small">chưa</span>)],
    ['LTV÷CPI cuối', (c) => <RatioPill r={c.ratio_last} />],
    ['Số user của tệp (GA4)', (c) => F.int(c.new_users)],
    ['Cài trả phí (Adjust)', (c) => F.int(c.paid)],
    ['Chi ($)', (c) => F.money(c.cost)],
    ['Doanh thu cuối ($)', (c) => F.money(c.rev_last)],
    ['Trong đó IAP ($)', (c) => F.money(c.iap_last)],
    ['DT từ organic (ước tính, $)', (c) => (c.new_users > 0 ? F.money(c.rev_last * Math.max(0, c.new_users - c.paid) / c.new_users) : '—')],
    ['Lợi nhuận ($)', (c) => <span className={c.profit >= 0 ? 'pos' : 'neg'}>{F.money(c.profit)}</span>],
    ['Cỡ mẫu', (c) => <span className={`s-${c.sample === 'đủ' ? 'full' : c.sample === 'xu hướng' ? 'trend' : 'small'}`}>{c.sample}</span>],
  ]
  if (cfg.kind === 'day') {
    const ga = (fn: (a: LtvAdmobRow) => React.ReactNode) => (c: (typeof C)[number]): React.ReactNode => {
      const a = admobBy.get(c.code); return a ? fn(a) : '—'
    }
    R.push(
      ['eCPM (AdMob, $)', ga((a) => F.money(a.ecpm))],
      ['Show rate (AdMob)', ga((a) => pctRate(a.show_rate))],
      ['Match rate (AdMob)', ga((a) => pctRate(a.match_rate))],
      ['CTR (AdMob)', ga((a) => pctRate(a.ctr, 1))],
    )
  }
  const ages: number[] = []
  for (let a = 0; a <= maxAge; a++) ages.push(a)
  const ratioAt: Record<string, Record<number, number | null>> = {}
  C.forEach((c) => { ratioAt[c.code] = {}; c.series.forEach((p) => { ratioAt[c.code][p.age] = p.ratio }) })
  const xt = [0, 7, 14, 30, 45, 60, 80, 100, 120, 150, 180].filter((t) => t <= maxAge)
  const vis = C.filter((c) => !hidden.has(c.code))
  const ymaxRatio = (() => { let m = 120; C.forEach((c) => c.series.forEach((p) => { if (p.ratio) m = Math.max(m, p.ratio) })); return Math.ceil(m / 20) * 20 })()
  const ymaxLtv = (() => { let m = 0; C.forEach((c) => c.series.forEach((p) => { if (p.ltv) m = Math.max(m, p.ltv) })); return Math.ceil(m * 20) / 20 || 0.1 })()
  const toggleLeg = (k: string) => { const s = new Set(hidden); s.has(k) ? s.delete(k) : s.add(k); setHidden(s) }
  const cur = cfg.disp(cohort)

  return (
    <div className="ltv-wk-layout">
      <aside className={`ltv-wk-rail ${collapsed ? 'collapsed' : ''}`}>
        <div className="rh">
          <button className="ltv-rtog" onClick={() => setCollapsed(!collapsed)} title={`Thu/mở ${cfg.noun}`}>{collapsed ? '▶' : '◀'}</button>
          <span title={showAll ? `LTV÷CPI cuối của Toàn app mỗi ${cfg.noun}` : 'Trung bình LTV÷CPI cuối của các quốc gia đang chọn'}>{cfg.nounCap} · ÷CPI {showAll ? 'cuối' : 'TB'}</span>
        </div>
        {rail.map((r) => (
          <div key={r.week_start} className={`ltv-wk-item ${r.week_start === cohort ? 'on' : ''}`} onClick={() => { setCohort(r.week_start); setHidden(new Set()) }}>
            <div className="wi-main">
              <span>{r.disp}</span>
              <span className="wi-sub">{r.max_age}d · {F.int(r.users)} user</span>
            </div>
            <span className={`wi-r ${r.cl}`}>{r.ratio == null ? '—' : F.pct(r.ratio)}</span>
          </div>
        ))}
      </aside>
      <div className="ltv-wk-main">
        <div className="ltv-wk-nav">
          <button disabled={idx >= WS.length - 1} onClick={() => setCohort(WS[idx + 1].week_start)} title={`${cfg.nounCap} cũ hơn`}>◀</button>
          <button disabled={idx <= 0} onClick={() => setCohort(WS[idx - 1].week_start)} title={`${cfg.nounCap} mới hơn`}>▶</button>
          <span className="cur">{cfg.nounCap} {cur} · {maxAge}d</span>
        </div>

        <div className="ltv-card">
          <h2>Nhóm cài {cfg.noun} {cur} · tuổi 0–{maxAge} ngày · chỉ số: {metricLabel(metric)}{play > 0 ? ` · sau phí Play ${Math.round(play * 100)}%` : ''}</h2>
          <p className="sub">LTV÷CPI ≥100% = hòa vốn. Lợi nhuận = doanh thu (sau phí) − chi. “DT từ organic” = phần doanh thu ước tính từ user KHÔNG qua cài trả phí (user của tệp GA4 − cài trả phí Adjust, giả định LTV đều nhau) — nguồn này miễn chi phí nên LTV÷CPI &lt;100% vẫn có thể lãi.{cfg.kind === 'day' && ' Nhóm eCPM / show rate / match rate / CTR là số AdMob của TOÀN APP theo ngày lịch (mọi user hoạt động hôm đó), không bóc theo nhóm ngày cài.'}</p>
          <div className="ltv-scroll">
            <table>
              <thead><tr><th className="k">Chỉ số \ Quốc gia</th>{C.map((c) => <th key={c.code} className={c.code === 'ALL' ? 'all' : ''}>{c.name}</th>)}</tr></thead>
              <tbody>
                {R.map(([lbl, fn]) => (
                  <tr key={lbl}><td className="k">{lbl}</td>{C.map((c) => <td key={c.code} className={c.code === 'ALL' ? 'all' : ''}>{fn(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ltv-card">
          <div className="ltv-charts">
            <div>
              <h2>LTV÷CPI theo ngày tuổi (100% = hòa vốn)</h2>
              <LineChart series={vis.map((c) => ({ color: colorOf(c.code, C.indexOf(c)), pts: c.series.map((p) => ({ x: p.age, y: p.ratio })) }))}
                ymax={ymaxRatio} xmax={maxAge} breakeven={100} yfmt={(v) => Math.round(v) + '%'} xlabel="tuổi (ngày)" xticks={xt} />
            </div>
            <div>
              <h2>LTV theo ngày tuổi ($ mỗi user mới)</h2>
              <LineChart series={vis.map((c) => ({ color: colorOf(c.code, C.indexOf(c)), pts: c.series.map((p) => ({ x: p.age, y: p.ltv })) }))}
                ymax={ymaxLtv} xmax={maxAge} yfmt={(v) => '$' + v.toFixed(2)} xlabel="tuổi (ngày)" xticks={xt} />
            </div>
          </div>
          <Legend items={C.map((c) => ({ key: c.code, name: c.name, color: colorOf(c.code, C.indexOf(c)) }))} hidden={hidden} onToggle={toggleLeg} />
        </div>

        <div className="ltv-card">
          <h2>Bảng LTV÷CPI theo từng ngày tuổi</h2>
          <p className="sub">Mỗi hàng một ngày tuổi, mỗi cột một quốc gia (như Google Sheet).</p>
          <div className="ltv-scroll" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table>
              <thead><tr><th className="k">Ngày</th>{C.map((c) => <th key={c.code} className={c.code === 'ALL' ? 'all' : ''}>{c.name}</th>)}</tr></thead>
              <tbody>
                {ages.map((a) => (
                  <tr key={a}><td className="k">{a}</td>{C.map((c) => {
                    const r = ratioAt[c.code][a]
                    return <td key={c.code} className={`${c.code === 'ALL' ? 'all' : ''} ${ratioClass(r)}`}>{r == null ? '' : F.pct(r)}</td>
                  })}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------- VIEW 2 ----------------
function CompareView({ metric, play, order, ages, v2hidden, setV2hidden }: {
  metric: Metric; play: number; order: string[]; ages: number[]; v2hidden: Set<string>; setV2hidden: (s: Set<string>) => void
}) {
  const q = useQuery({
    queryKey: ['ltv', 'compare', order.join(','), ages.join(',')],
    queryFn: () => ltvRows({ countries: order, ages }), enabled: order.length > 0 && ages.length > 0,
  })
  if (!order.length) return <div className="ltv-card">Chọn quốc gia để so sánh.</div>
  if (q.isLoading) return <div className="ltv-card">Đang tải…</div>
  if (q.error) return <div className="ltv-card">Lỗi: {(q.error as Error).message}</div>
  const rows = q.data ?? []

  const weeks = [...new Set(rows.map((r) => r.week_start))].sort()
  const windex = new Map(weeks.map((w, i) => [w, i]))
  const names: Record<string, string> = {}
  type SK = string // code|age
  const ser = new Map<SK, { code: string; age: number; points: ({ ltv: number | null; ratio: number | null } | null)[] }>()
  const nu: Record<string, number> = {}
  const cpimap: Record<string, number | null> = {}
  for (const r of rows) {
    names[r.country_code] = r.country_name ?? (r.country_code === 'ALL' ? 'Toàn app' : r.country_code)
    const key = `${r.country_code}|${r.age}`
    let s = ser.get(key)
    if (!s) { s = { code: r.country_code, age: r.age, points: Array(weeks.length).fill(null) }; ser.set(key, s) }
    const cpi = Number(r.paid_installs ?? 0) > 0 ? Number(r.cost) / Number(r.paid_installs) : null
    const rev = revCum(metric, play, Number(r.cum_ad ?? 0), Number(r.cum_purchase ?? 0))
    const ltv = Number(r.new_users ?? 0) > 0 ? rev / Number(r.new_users) : null
    const wi = windex.get(r.week_start)!
    s.points[wi] = { ltv, ratio: ltv != null && cpi ? (ltv / cpi) * 100 : null }
    nu[`${r.country_code}|${wi}`] = Number(r.new_users ?? 0)
    cpimap[`${r.country_code}|${wi}`] = cpi
  }
  const series = [...ser.values()].map((s) => ({
    ...s, color: '', name: names[s.code] ?? s.code, label: `${names[s.code] ?? s.code} · D${s.age}`,
  })).sort((a, b) => (a.code === 'ALL' ? 0 : 1) - (b.code === 'ALL' ? 0 : 1) || a.code.localeCompare(b.code) || a.age - b.age)
  series.forEach((s, i) => { s.color = s.code === 'ALL' && s.age === ages[0] ? '#1b2430' : PALETTE[i % PALETTE.length] })
  const cnames = order.filter((c) => names[c]).map((c) => ({ code: c, name: names[c] }))
  const wl = weeks.map((w) => weekLabel(w).label)
  const step = Math.ceil(weeks.length / 8) || 1
  const xt = weeks.map((_, i) => i).filter((i) => i % step === 0)
  const xtl = xt.map((i) => wl[i])
  const vis = series.filter((s) => !v2hidden.has(`${s.code}|${s.age}`))
  const toggleLeg = (k: string) => { const s = new Set(v2hidden); s.has(k) ? s.delete(k) : s.add(k); setV2hidden(s) }
  const ymax = (key: 'ltv' | 'ratio', be: boolean) => {
    let m = be ? 120 : 0
    series.forEach((s) => s.points.forEach((p) => { if (p && p[key] != null) m = Math.max(m, p[key]!) }))
    return be ? Math.ceil(m / 20) * 20 : Math.ceil(m * 20) / 20 || 0.1
  }
  const sByKey = new Map(series.map((s) => [`${s.code}|${s.age}`, s]))

  return (
    <>
      <div className="ltv-card">
        <h2>So sánh LTV cùng ngày tuổi, qua các tuần cài</h2>
        <p className="sub">Mỗi đường = một (quốc gia · mốc tuổi). Chọn nhiều nước ở menu, nhiều mốc tuổi ở trên. Chỉ số: {metricLabel(metric)}.</p>
        <div className="ltv-charts">
          <div><h2>LTV ($)</h2>
            <LineChart series={vis.map((s) => ({ color: s.color, pts: s.points.map((p, i) => ({ x: i, y: p ? p.ltv : null })) }))}
              ymax={ymax('ltv', false)} xmax={weeks.length - 1} yfmt={(v) => '$' + v.toFixed(2)} xlabel="tuần cài (cũ→mới)" xticks={xt} xtlabels={xtl} /></div>
          <div><h2>LTV÷CPI (%)</h2>
            <LineChart series={vis.map((s) => ({ color: s.color, pts: s.points.map((p, i) => ({ x: i, y: p ? p.ratio : null })) }))}
              ymax={ymax('ratio', true)} xmax={weeks.length - 1} breakeven={100} yfmt={(v) => Math.round(v) + '%'} xlabel="tuần cài (cũ→mới)" xticks={xt} xtlabels={xtl} /></div>
        </div>
        <Legend items={series.map((s) => ({ key: `${s.code}|${s.age}`, name: s.label, color: s.color }))} hidden={v2hidden} onToggle={toggleLeg} />
      </div>
      <div className="ltv-card ltv-scroll">
        <table>
          <thead>
            <tr><th className="k" rowSpan={2}>Tuần cài</th>{cnames.map((c) => <th key={c.code} colSpan={1 + ages.length * 2} style={{ textAlign: 'center' }}>{c.name}</th>)}</tr>
            <tr>{cnames.flatMap((c) => [<th key={`${c.code}-cpi`}>CPI</th>, ...ages.flatMap((a) => [<th key={`${c.code}-l${a}`}>LTV D{a}</th>, <th key={`${c.code}-r${a}`}>÷CPI D{a}</th>])])}</tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={w}><td className="k">{weekLabel(w).label}</td>
                {cnames.flatMap((c) => [
                  <td key={`${c.code}-cpi`}>{F.money(cpimap[`${c.code}|${i}`] ?? null)}</td>,
                  ...ages.flatMap((a) => {
                    const p = sByKey.get(`${c.code}|${a}`)?.points[i]
                    return [
                      <td key={`${c.code}-l${a}`}>{p && p.ltv != null ? F.money(p.ltv) : ''}</td>,
                      <td key={`${c.code}-r${a}`} className={ratioClass(p?.ratio)}>{p && p.ratio != null ? F.pct(p.ratio) : ''}</td>,
                    ]
                  }),
                ])}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

// ---------------- VIEW 3 ----------------
function ContribView({ date, metric, play }: { date: string; metric: Metric; play: number }) {
  const q = useQuery({ queryKey: ['ltv', 'contrib', date, metric, play], queryFn: () => ltvContrib(date), enabled: !!date })
  const [open, setOpen] = useState(false)
  if (!date) return <div className="ltv-card">Chọn ngày.</div>
  if (q.isLoading) return <div className="ltv-card">Đang tải…</div>
  if (q.error) return <div className="ltv-card">Lỗi: {(q.error as Error).message}</div>
  const d = q.data!
  const maxAge = d.ages.length ? Math.max(...d.ages.map((a) => a.age)) : 0
  const revAt: Record<number, number> = {}
  d.ages.forEach((a) => { revAt[a.age] = revDay(metric, play, Number(a.ad), Number(a.rev)) })
  const spend = Number(d.spend_today ?? 0)
  const total = d.ages.reduce((s, a) => s + (revAt[a.age] || 0), 0)
  const cum: { cum: number; pct: number | null }[] = []
  let acc = 0, beAge: number | null = null
  for (let a = 0; a <= maxAge; a++) { acc += revAt[a] || 0; const pct = spend > 0 ? (acc / spend) * 100 : null; cum[a] = { cum: acc, pct }; if (beAge === null && spend > 0 && acc >= spend) beAge = a }
  const maxCumPct = spend > 0 ? (acc / spend) * 100 : 0
  const roas = spend > 0 ? (total / spend) * 100 : null
  const cumAt = (a: number) => cum[Math.min(a, maxAge)] ?? { cum: 0, pct: spend > 0 ? 0 : null }
  const colors: Record<string, string> = { W0: '#2f6df0', W1: '#1a9d6b', W2: '#c77d12', W3: '#8e44c9', W4: '#0b8fa8', older: '#9aa4b0' }
  const sumRev = (lo: number, hi: number) => { let s = 0; for (let a = lo; a <= Math.min(hi, maxAge); a++) s += revAt[a] || 0; return s }
  const buckets: [string, number, number, string, boolean?][] = [
    ['W0', 0, 7, 'W0 (tuần này · D0–D7)', true], ['W1', 8, 13, 'W1 (tuần trước)'], ['W2', 14, 20, 'W2'],
    ['W3', 21, 27, 'W3'], ['W4', 28, 34, 'W4'], ['older', 35, maxAge, 'Cũ hơn (≥5 tuần)'],
  ]
  const Bar = ({ p }: { p: number }) => (
    <div className="ltv-cbar"><div className="track"><div className="fill" style={{ width: `${Math.min(100, p || 0)}%`, background: 'var(--ltv-accent)' }} /></div><span className="pv">{(p || 0).toFixed(1)}%</span></div>
  )
  const cumpc = (pct: number | null) => (pct == null ? '—' : <span className={pct >= 100 ? 'pos' : ''}>{pct.toFixed(0)}%</span>)

  return (
    <div className="ltv-card">
      <h2>Hoà vốn trong ngày {date} theo tuổi cohort · chỉ số: {metricLabel(metric)}</h2>
      <p className="sub">
        Thu hôm nay <b>{F.money(total)}</b> · chi UA hôm nay <b>{F.money(spend)}</b>{roas != null ? <> · daily ROAS <b>{roas.toFixed(0)}%</b></> : null}.{' '}
        {spend <= 0 ? 'Ngày này không có chi UA nên không xét hoà vốn'
          : beAge != null ? <>Hoà vốn ngày tại <b style={{ color: 'var(--ltv-good)' }}>D{beAge}</b> — chỉ cần user ≤ {beAge} ngày tuổi là đủ bù chi hôm nay</>
            : <>Chưa hoà vốn trong ngày — doanh thu hôm nay mới bù <b>{maxCumPct.toFixed(0)}%</b> chi</>}.
      </p>
      <div className="ltv-charts">
        <div><h2>Doanh thu cộng dồn ÷ chi hôm nay (%), theo tuổi</h2>
          {spend > 0 ? (
            <LineChart series={[{ color: '#2f6df0', pts: Array.from({ length: maxAge + 1 }, (_, a) => ({ x: a, y: cum[a].pct })) }]}
              ymax={Math.max(120, Math.ceil(maxCumPct / 20) * 20)} xmax={maxAge} breakeven={100}
              yfmt={(v) => Math.round(v) + '%'} xlabel="tuổi (ngày)" xticks={[0, 7, 15, 30, 45, 60, 90, 120, 150, 180].filter((t) => t <= maxAge)} />
          ) : <p className="sub">Ngày này không có chi UA.</p>}
        </div>
        <div><div className="ltv-scroll">
          <table>
            <thead><tr><th className="k">Tuổi cohort</th><th>Doanh thu</th><th>Tỷ trọng DT</th><th>Cộng dồn</th><th>÷ chi hôm nay</th></tr></thead>
            <tbody>
              {buckets.map(([key, lo, hi, label, tog]) => {
                const rev = sumRev(lo, hi); const c = cumAt(Math.min(hi, maxAge))
                const rows = [
                  <tr key={key} className={tog ? 'ctog' : ''} onClick={tog ? () => setOpen((v) => !v) : undefined}>
                    <td className="k">{tog ? <span className="caret">{open ? '▾' : '▸'}</span> : null}<span className="cdot" style={{ background: colors[key] }} />{label}</td>
                    <td>{F.money(rev)}</td><td><Bar p={total > 0 ? (rev / total) * 100 : 0} /></td><td>{F.money(c.cum)}</td><td>{cumpc(c.pct)}</td>
                  </tr>,
                ]
                if (tog && open) for (let a = lo; a <= Math.min(hi, maxAge); a++) {
                  const c2 = cumAt(a)
                  rows.push(
                    <tr key={`${key}-${a}`} className="cdetail"><td className="k">D{a}</td><td>{F.money(revAt[a] || 0)}</td>
                      <td><Bar p={total > 0 ? ((revAt[a] || 0) / total) * 100 : 0} /></td><td>{F.money(c2.cum)}</td><td>{cumpc(c2.pct)}</td></tr>,
                  )
                }
                return rows
              })}
            </tbody>
          </table>
        </div></div>
      </div>
      <p className="note">Cột “Doanh thu” = theo đúng ngày phát sinh (không cộng dồn). Cột “Cộng dồn ÷ chi hôm nay” cộng doanh thu từ D0 trở xuống rồi chia chi UA của ngày: chạm <b>100%</b> ở tuổi nào nghĩa là chỉ cần user tới tuổi đó đã bù đủ chi UA hôm nay. Bấm W0 để mở D0–D7.</p>
      <p className="note" style={{ color: 'var(--ltv-warn)' }}>⚠ Dữ liệu tính từ 2026-06-02 (tệp cài đầu tiên): “Thu hôm nay” và nhóm “Cũ hơn” CHƯA gồm user cài <b>trước 2026-06-02</b> — nhóm này vẫn sinh tiền (tháng 11/2026 ~27% doanh thu) nên hai số đó <b>thấp hơn thực tế</b>. View “Hòa vốn theo quốc gia / So sánh tuần cài” KHÔNG bị ảnh hưởng.</p>
    </div>
  )
}

// ---------------- CSS (port từ index.html, scope dưới .ltv-root) ----------------
function LtvStyle() {
  return (
    <style>{`
.ltv-root{--ltv-bg:#f6f7f9;--ltv-panel:#fff;--ltv-ink:#1b2430;--ltv-muted:#67727f;--ltv-line:#e4e8ee;--ltv-accent:#2f6df0;
  --ltv-good:#1a9d6b;--ltv-bad:#d64545;--ltv-warn:#c77d12;--ltv-grid:#eef1f5;
  font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:var(--ltv-ink);
  background:var(--ltv-panel);border:1px solid var(--ltv-line);border-radius:12px;overflow:hidden}
.ltv-root *{box-sizing:border-box}
.ltv-header{padding:12px 16px;background:var(--ltv-panel);border-bottom:1px solid var(--ltv-line);display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.ltv-header h1{font-size:15px;margin:0;font-weight:650}
.ltv-fresh{margin-left:auto;font-size:11.5px;color:var(--ltv-muted);text-align:right}
.ltv-tabs{display:flex;gap:2px;padding:0 16px;background:var(--ltv-panel);border-bottom:1px solid var(--ltv-line);overflow-x:auto}
.ltv-tab{padding:9px 14px;font-size:13px;color:var(--ltv-muted);border-bottom:2px solid transparent;white-space:nowrap;cursor:pointer}
.ltv-tab.active{color:var(--ltv-ink);font-weight:650;border-bottom-color:var(--ltv-accent)}
.ltv-bar{display:flex;gap:16px;align-items:flex-end;padding:12px 16px;flex-wrap:wrap}
.ltv-fld{display:flex;flex-direction:column;gap:4px}
.ltv-fld label{font-size:11px;color:var(--ltv-muted);text-transform:uppercase;letter-spacing:.03em}
.ltv-root select,.ltv-root input[type=number],.ltv-root input[type=date],.ltv-root input[type=search]{font:13px inherit;padding:6px 9px;border:1px solid var(--ltv-line);border-radius:7px;background:#fff;color:var(--ltv-ink)}
.ltv-seg{display:inline-flex;border:1px solid var(--ltv-line);border-radius:7px;overflow:hidden;background:#fff}
.ltv-seg button{border:0;background:transparent;padding:6px 11px;cursor:pointer;color:var(--ltv-muted);font:13px inherit}
.ltv-seg button.on{background:var(--ltv-accent);color:#fff;font-weight:600}
.ltv-cols{display:flex;gap:16px;align-items:flex-start;padding:0 16px 24px}
.ltv-wrap{flex:1 1 auto;min-width:0}
.ltv-rside{position:sticky;top:8px;flex:0 0 268px;border:1px solid var(--ltv-line);border-radius:12px;background:var(--ltv-panel);max-height:calc(100vh - 20px);display:flex;flex-direction:column;overflow:hidden}
.ltv-rside.collapsed{flex-basis:44px}
.ltv-rside.collapsed .ltv-rside-body{display:none}
.ltv-rside-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--ltv-line)}
.ltv-rside.collapsed .ltv-rside-head{border-bottom:0;flex-direction:column;padding:10px 6px}
.ltv-rside.collapsed .ltv-rside-title{writing-mode:vertical-rl;margin-top:8px}
.ltv-rside.collapsed .ltv-rtog{transform:rotate(180deg)}
.ltv-rside-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ltv-muted)}
.ltv-rside-count{margin-left:auto;font-size:11px;color:var(--ltv-muted)}
.ltv-rside.collapsed .ltv-rside-count{display:none}
.ltv-rtog{border:1px solid var(--ltv-line);background:var(--ltv-bg);border-radius:6px;width:26px;height:26px;cursor:pointer;flex:0 0 auto;color:var(--ltv-ink);font-size:12px}
.ltv-rside-body{padding:10px;display:flex;flex-direction:column;gap:8px;overflow:hidden;min-height:0}
.ltv-picklist{overflow-y:auto;border:1px solid var(--ltv-line);border-radius:8px;min-height:120px;max-height:calc(100vh - 220px)}
.ltv-citem{display:flex;align-items:center;gap:8px;padding:5px 11px;cursor:pointer;font-size:12.5px}
.ltv-citem:hover{background:#f6f9ff}
.ltv-citem .cv{margin-left:auto;color:var(--ltv-muted);font-variant-numeric:tabular-nums}
.ltv-citem.pin{border-bottom:1px solid var(--ltv-line);font-weight:600}
.ltv-linkbtn{border:0;background:none;color:var(--ltv-accent);cursor:pointer;font:12px inherit;padding:2px 4px}
.ltv-wk-layout{display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:start}
.ltv-wk-rail{position:sticky;top:8px;min-width:196px;border:1px solid var(--ltv-line);border-radius:12px;background:var(--ltv-panel);max-height:calc(100vh - 20px);overflow-y:auto}
.ltv-wk-rail.collapsed{width:40px}
.ltv-wk-rail.collapsed .ltv-wk-item{display:none}
.ltv-wk-rail.collapsed .rh span{display:none}
.ltv-wk-rail .rh{display:flex;align-items:center;gap:8px;padding:8px 10px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ltv-muted);border-bottom:1px solid var(--ltv-line);position:sticky;top:0;background:var(--ltv-panel);z-index:1}
.ltv-wk-item{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--ltv-line);font-size:12.5px}
.ltv-wk-item:hover{background:#f6f9ff}
.ltv-wk-item.on{background:var(--ltv-accent);color:#fff}
.ltv-wk-item.on .wi-sub{color:#dbe6ff}
.ltv-wk-item .wi-main{display:flex;flex-direction:column;line-height:1.25;min-width:0;white-space:nowrap}
.ltv-wk-item .wi-sub{font-size:10.5px;color:var(--ltv-muted);white-space:nowrap}
.ltv-wk-item .wi-r{margin-left:auto;font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;white-space:nowrap}
.ltv-wk-item.on .wi-r{background:rgba(255,255,255,.22);color:#fff}
.wi-r.g{background:#e3f6ee;color:#157a53}.wi-r.m{background:#fdf0d8;color:#8a5a00}.wi-r.b{background:#fde4e4;color:#b13636}.wi-r.x{background:#f0f2f6;color:#9aa4b0}
.ltv-wk-nav{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.ltv-wk-nav button{border:1px solid var(--ltv-line);background:#fff;color:var(--ltv-ink);border-radius:7px;width:30px;height:30px;cursor:pointer;font-size:14px}
.ltv-wk-nav button:disabled{opacity:.4;cursor:default}
.ltv-wk-nav .cur{font-weight:650}
.ltv-card{background:var(--ltv-panel);border:1px solid var(--ltv-line);border-radius:12px;padding:14px;margin-bottom:16px}
.ltv-card h2{font-size:13px;margin:0 0 2px;font-weight:650}
.ltv-card .sub{font-size:11.5px;color:var(--ltv-muted);margin:0 0 10px}
.ltv-scroll{overflow-x:auto}
.ltv-root table{border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.ltv-root th,.ltv-root td{padding:5px 8px;border-bottom:1px solid var(--ltv-line);white-space:nowrap;text-align:right}
.ltv-root th.k,.ltv-root td.k{text-align:left;position:sticky;left:0;background:var(--ltv-panel);font-weight:600;z-index:1;border-right:1px solid var(--ltv-line)}
.ltv-root thead th{font-size:11px;color:var(--ltv-muted);font-weight:600;background:#fafbfc;position:sticky;top:0}
.ltv-root thead th.all,.ltv-root tbody td.all{background:#f4f7ff}
.pos{color:var(--ltv-good)}.neg{color:var(--ltv-bad)}.mid{color:var(--ltv-warn)}
.ltv-pill{font-size:11px;padding:1px 6px;border-radius:999px;font-weight:600}
.ltv-pill.g{background:#e3f6ee;color:#157a53}.ltv-pill.m{background:#fdf0d8;color:#8a5a00}.ltv-pill.b{background:#fde4e4;color:#b13636}
.s-full{color:var(--ltv-good)}.s-trend{color:var(--ltv-warn)}.s-small{color:var(--ltv-muted)}
.ltv-charts{display:grid;grid-template-columns:1fr 1fr;gap:16px}
@media(max-width:900px){.ltv-charts{grid-template-columns:1fr}}
.ltv-legend{display:flex;flex-wrap:wrap;gap:8px 14px;margin-top:8px}
.ltv-legend span{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer}
.ltv-legend span.off{opacity:.35}
.ltv-legend i{width:12px;height:3px;border-radius:2px}
.ltv-root svg text{font:10px sans-serif;fill:var(--ltv-muted)}
.note{font-size:11.5px;color:var(--ltv-muted);line-height:1.55;margin-top:10px}
.ltv-cbar{display:flex;align-items:center;gap:8px;justify-content:flex-end}
.ltv-cbar .track{flex:0 0 70px;height:8px;background:var(--ltv-grid);border-radius:4px;overflow:hidden}
.ltv-cbar .fill{height:100%;border-radius:4px}
.ltv-cbar .pv{width:48px;text-align:right;font-variant-numeric:tabular-nums}
.cdot{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
tr.ctog{cursor:pointer}tr.ctog:hover td{background:#f6f9ff}
tr.ctog .caret{display:inline-block;width:14px;color:var(--ltv-muted)}
tr.cdetail td{background:#fafbfc}
tr.cdetail td.k{padding-left:32px;color:var(--ltv-muted);font-weight:500}
@media(max-width:760px){.ltv-cols{flex-direction:column}.ltv-rside{position:static;flex-basis:auto;width:100%;max-height:none}.ltv-wk-layout{grid-template-columns:1fr}.ltv-wk-rail{position:static;max-height:none}}
@media (prefers-color-scheme: dark){
  .ltv-root{--ltv-bg:#0b0f17;--ltv-panel:#111827;--ltv-ink:#e5e7eb;--ltv-muted:#9aa4b4;--ltv-line:#1f2a3a;--ltv-accent:#3b82f6;--ltv-good:#34d399;--ltv-bad:#f87171;--ltv-warn:#fbbf24;--ltv-grid:#1f2a3a;background:#0b0f17}
  .ltv-root select,.ltv-root input[type=number],.ltv-root input[type=date],.ltv-root input[type=search]{background:#0b0f17;color:var(--ltv-ink)}
  .ltv-seg,.ltv-wk-nav button,.ltv-rtog{background:#0b0f17}
  .ltv-root thead th{background:#0f1726}
  .ltv-root thead th.all,.ltv-root tbody td.all{background:#15223b}
  .ltv-citem:hover,.ltv-wk-item:hover,tr.ctog:hover td{background:#13203a}
  tr.cdetail td{background:#0d1422}
  .wi-r.g{background:#0c3a2a;color:#6ee7b7}.wi-r.m{background:#3a2e0c;color:#fcd34d}.wi-r.b{background:#3a1414;color:#fca5a5}.wi-r.x{background:#1f2a3a;color:#9aa4b4}
  .ltv-pill.g{background:#0c3a2a;color:#6ee7b7}.ltv-pill.m{background:#3a2e0c;color:#fcd34d}.ltv-pill.b{background:#3a1414;color:#fca5a5}
}
`}</style>
  )
}
