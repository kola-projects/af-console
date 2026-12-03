// [3.56.0] DateRangePicker — ô chọn khoảng ngày: một ô hiện "dd/mm/yyyy – dd/mm/yyyy", bấm mở bảng gồm
// cột lối tắt bên trái (Hôm nay, 7 ngày qua, Tháng trước…) và lịch tháng bên phải, chân bảng có Huỷ / Áp dụng.
//   • Bấm một lối tắt  → áp dụng ngay và đóng bảng (một lần bấm là xong).
//   • Chọn tay trên lịch → bấm ngày đầu rồi ngày cuối (bấm ngược thứ tự tự đổi chỗ), hoặc gõ vào hai ô
//     Từ / Đến; CHỈ khi bấm "Áp dụng" thì nơi gọi mới nhận khoảng ngày mới.
// Vì sao không dùng hai <input type="date">: mỗi lần đổi một ô là báo cáo tính lại với khoảng dở dang (ngày đầu
// mới + ngày cuối cũ), và người dùng không có điểm nào để "chốt". Ở đây khoảng ngày chỉ đổi một lần, lúc Áp dụng.
// Ngày là chuỗi YYYY-MM-DD; component không tự suy "hôm nay" — nơi gọi truyền `max` (theo giờ Việt Nam).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'

export type DateShortcut = { id: string; label: string; from: string; to: string; title?: string }

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
/** 2026-12-03 → 03/12/2026 */
const show = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
/** "3/12/2026", "03-12-2026" hoặc "2026-12-03" → 2026-12-03; không hợp lệ → null */
function parse(text: string): string | null {
  const t = text.trim()
  let y: number, m: number, d: number
  let r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t)
  if (r) {
    d = Number(r[1]); m = Number(r[2]); y = Number(r[3])
  } else {
    r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
    if (!r) return null
    y = Number(r[1]); m = Number(r[2]); d = Number(r[3])
  }
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? iso(y, m, d) : null
}
const dayCount = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1

/** 6 tuần × 7 ngày của tháng `ym` (YYYY-MM), tuần bắt đầu thứ Hai. */
function monthGrid(ym: string): string[] {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7))
  const first = new Date(Date.UTC(y, m - 1, 1))
  const start = new Date(first)
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7))
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start)
    d.setUTCDate(start.getUTCDate() + i)
    return d.toISOString().slice(0, 10)
  })
}
const shiftMonth = (ym: string, by: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + by, 1))
  return d.toISOString().slice(0, 7)
}

const FIELD = 'rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-950'
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function DateRangePicker({ from, to, onApply, shortcuts, max, note, label = 'Khoảng thời gian' }: {
  from: string
  to: string
  onApply: (from: string, to: string) => void
  shortcuts: DateShortcut[]
  /** Ngày muộn nhất chọn được (thường là hôm nay). */
  max?: string
  /** Ghi chú ở chân bảng theo khoảng đang chọn dở (vd cảnh báo khoảng quá dài). */
  note?: (from: string, to: string) => string | null
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [dFrom, setDFrom] = useState(from)
  const [dTo, setDTo] = useState(to)
  /** true = đã bấm ngày đầu trên lịch, lần bấm kế là ngày cuối. */
  const [picking, setPicking] = useState(false)
  const [month, setMonth] = useState(to.slice(0, 7))
  const [tFrom, setTFrom] = useState(show(from))
  const [tTo, setTTo] = useState(show(to))
  const box = useRef<HTMLDivElement>(null)

  const setDraft = (a: string, b: string) => {
    const [x, y] = a <= b ? [a, b] : [b, a]
    setDFrom(x); setDTo(y); setTFrom(show(x)); setTTo(show(y))
  }
  const openPanel = () => {
    setDraft(from, to)
    setPicking(false)
    setMonth(to.slice(0, 7))
    setOpen(true)
  }
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])

  const days = useMemo(() => monthGrid(month), [month])
  const apply = (a: string, b: string) => {
    const [x, y] = a <= b ? [a, b] : [b, a]
    onApply(x, y)
    setOpen(false)
  }
  const clickDay = (d: string) => {
    if (max && d > max) return
    if (!picking) { setDraft(d, d); setPicking(true) }
    else { setDraft(dFrom, d); setPicking(false) }
  }
  /** Gõ xong một ô Từ / Đến: hợp lệ thì nhận, không thì trả lại giá trị đang chọn. */
  const commitText = (which: 'from' | 'to') => {
    const v = parse(which === 'from' ? tFrom : tTo)
    if (!v || (max && v > max)) { setTFrom(show(dFrom)); setTTo(show(dTo)); return }
    if (which === 'from') setDraft(v, v > dTo ? v : dTo)
    else setDraft(v < dFrom ? v : dFrom, v)
    setPicking(false)
    setMonth(v.slice(0, 7))
  }
  const activeShortcut = shortcuts.find((s) => s.from === dFrom && s.to === dTo)?.id
  const n = dayCount(dFrom, dTo)
  const hint = note?.(dFrom, dTo) ?? null
  const nextDisabled = !!max && shiftMonth(month, 1) > max.slice(0, 7)

  return (
    <div className="relative" ref={box}>
      <button type="button" className={`${FIELD} inline-flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-900`} onClick={() => (open ? setOpen(false) : openPanel())}
        aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${show(from)} đến ${show(to)}`}>
        <span className="tabular-nums">{from === to ? show(from) : `${show(from)} – ${show(to)}`}</span>
        <Calendar className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
      </button>
      {open && (
        <div role="dialog" aria-label={label}
          className="absolute right-0 z-30 mt-1 flex w-max max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-neutral-200 bg-white text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-950">
          <ul className="w-40 flex-none border-r border-neutral-200 bg-neutral-50 py-2 dark:border-neutral-800 dark:bg-neutral-900" aria-label="Chọn nhanh">
            {shortcuts.map((s) => (
              <li key={s.id}>
                <button type="button" title={s.title ?? `${show(s.from)} – ${show(s.to)}`} onClick={() => apply(s.from, s.to)}
                  className={`block w-full px-4 py-1.5 text-left hover:bg-neutral-200 dark:hover:bg-neutral-800 ${activeShortcut === s.id ? 'font-medium text-primary-700 dark:text-primary-300' : ''}`}>
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="p-3">
            <div className="flex gap-3">
              {([['from', 'Từ', tFrom, setTFrom], ['to', 'Đến', tTo, setTTo]] as const).map(([which, text, value, set]) => (
                <label key={which} className="grid gap-1 text-xs text-neutral-500">
                  {text}
                  <input className={`${FIELD} w-32 tabular-nums`} value={value} placeholder="dd/mm/yyyy" inputMode="numeric"
                    onChange={(e) => set(e.target.value)} onBlur={() => commitText(which)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitText(which) } }} />
                </label>
              ))}
            </div>
            <div className="mt-3 flex items-center">
              <button type="button" className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-900" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="mx-auto font-medium">Tháng {Number(month.slice(5, 7))}/{month.slice(0, 4)}</span>
              <button type="button" className="rounded p-1 hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-neutral-900" disabled={nextDisabled} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Tháng sau">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-7 text-center">
              {WEEKDAYS.map((w) => <span key={w} className="py-1 text-xs text-neutral-500">{w}</span>)}
              {days.map((d) => {
                const outside = d.slice(0, 7) !== month
                const disabled = !!max && d > max
                const edge = d === dFrom || d === dTo
                const inside = d > dFrom && d < dTo
                return (
                  <button key={d} type="button" disabled={disabled} onClick={() => clickDay(d)} aria-label={show(d)} aria-pressed={edge}
                    className={`h-8 w-9 tabular-nums ${
                      edge ? 'rounded bg-primary-600 font-medium text-white'
                      : inside ? 'bg-primary-50 dark:bg-primary-950'
                      : 'rounded hover:bg-neutral-100 dark:hover:bg-neutral-900'
                    } ${disabled ? 'cursor-not-allowed opacity-30' : ''} ${outside && !edge ? 'text-neutral-400 dark:text-neutral-600' : ''}`}>
                    {Number(d.slice(8, 10))}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <span className="mr-auto max-w-56 text-xs text-neutral-500">
                {picking ? 'Bấm ngày kết thúc' : `${n} ngày`}
                {hint && !picking && <> · {hint}</>}
              </span>
              <button type="button" className={`${FIELD} hover:bg-neutral-100 dark:hover:bg-neutral-900`} onClick={() => setOpen(false)}>Huỷ</button>
              <button type="button" className="rounded bg-primary-600 px-3 py-1 text-sm font-medium text-white hover:bg-primary-700" onClick={() => apply(dFrom, dTo)}>Áp dụng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
