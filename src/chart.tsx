// Small SVG charts: a smooth line (with area and a finger to read values) and plain bars.
import { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { dayMonth, monthName, fmt } from './util'

function useWidth(fallback = 320) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => setW(Math.max(120, el.clientWidth))
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Monotone cubic path through points (no overshoot, like Swift Charts' .monotone). */
function smooth(pts: [number, number][]): string {
  const n = pts.length
  if (n === 0) return ''
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`
  const dx: number[] = [], dy: number[] = [], m: number[] = []
  for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0]); dy.push(pts[i + 1][1] - pts[i][1]); m.push(dx[i] === 0 ? 0 : dy[i] / dx[i]) }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i] }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`
  }
  return d
}

function niceTicks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo
  if (span <= 0) return [lo]
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw) ?? raw
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

export interface LinePoint { x: number; y: number }
export interface Series { points: LinePoint[]; color?: string; dashed?: boolean; dots?: boolean; area?: boolean; width?: number }

/** A line chart over dates (x = ms) or plain numbers. Drag across to pick a point. */
export function LineChart({ series, height = 180, floor, ceiling, xDates = true, xMin, xMax, picked, onPick, yFormat = fmt, marks, xTicks }: {
  series: Series[]; height?: number; floor?: number; ceiling?: number; xDates?: boolean; xMin?: number; xMax?: number
  picked?: LinePoint | null; onPick?: (p: LinePoint | null) => void; yFormat?: (v: number) => string
  marks?: { x: number; y: number; color: string; r?: number }[]; xTicks?: number[]
}) {
  const [ref, width] = useWidth()
  const all = series.flatMap(s => s.points)
  if (!all.length) return <div ref={ref} style={{ height }} />
  const xs = all.map(p => p.x), ys = [...all.map(p => p.y), ...(marks ?? []).map(m => m.y)]
  const x0 = xMin ?? Math.min(...xs), x1 = xMax ?? Math.max(...xs)
  let lo = floor ?? Math.min(...ys), hi = ceiling ?? Math.max(...ys)
  if (hi - lo < 1e-9) { lo -= 1; hi += 1 }
  const padL = 6, padR = 38, padT = 8, padB = 22
  const W = width, H = height
  const sx = (x: number) => padL + (x1 === x0 ? (W - padL - padR) / 2 : ((x - x0) / (x1 - x0)) * (W - padL - padR))
  const sy = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * (H - padT - padB)
  const ticks = niceTicks(lo, hi)
  const xt = xTicks ?? (() => {
    if (!xDates) return niceTicks(x0, x1, 5)
    const n = Math.min(4, Math.max(2, Math.floor((W - 60) / 80)))
    return Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1))
  })()
  const span = x1 - x0
  const xLabel = (x: number) => (!xDates ? fmt(x) : span > 300 * 86_400_000 ? `${monthName(x)} ${String(new Date(x).getFullYear()).slice(2)}` : dayMonth(x))
  const pick = (e: PointerEvent) => {
    if (!onPick) return
    const r = (e.currentTarget as SVGElement).getBoundingClientRect()
    const px = e.clientX - r.left
    let best: LinePoint | null = null, bd = Infinity
    for (const p of series[0]?.points ?? []) { const d = Math.abs(sx(p.x) - px); if (d < bd) { bd = d; best = p } }
    onPick(best)
  }
  return (
    <div ref={ref} style="width:100%;touch-action:pan-y">
      <svg width={W} height={H} style="display:block;overflow:visible"
        onPointerDown={e => { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); pick(e as unknown as PointerEvent) }}
        onPointerMove={e => { if ((e as PointerEvent).buttons || (e as PointerEvent).pointerType === 'touch') pick(e as unknown as PointerEvent) }}
        onPointerUp={() => onPick?.(null)} onPointerCancel={() => onPick?.(null)} onPointerLeave={() => onPick?.(null)}>
        <defs>
          {series.map((s, i) => (
            <linearGradient id={`g${i}-${W}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color={s.color ?? 'var(--olive)'} stop-opacity="0.28" />
              <stop offset="1" stop-color={s.color ?? 'var(--olive)'} stop-opacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map(t => (
          <g>
            <line x1={padL} x2={W - padR} y1={sy(t)} y2={sy(t)} stroke="rgba(0,0,0,0.07)" />
            <text x={W - padR + 6} y={sy(t) + 4} font-size="11" fill="rgba(29,29,27,0.5)" font-family="-apple-system,system-ui,sans-serif">{yFormat(t)}</text>
          </g>
        ))}
        {xt.map(x => (
          <text x={sx(x)} y={H - 5} font-size="11" fill="rgba(29,29,27,0.5)" text-anchor="middle" font-family="-apple-system,system-ui,sans-serif">{xLabel(x)}</text>
        ))}
        {series.map((s, i) => {
          const pts = [...s.points].sort((a, b) => a.x - b.x).map(p => [sx(p.x), sy(p.y)] as [number, number])
          const d = smooth(pts)
          return (
            <g>
              {s.area !== false && pts.length > 1 && <path d={`${d} L${pts[pts.length - 1][0]},${sy(lo)} L${pts[0][0]},${sy(lo)} Z`} fill={`url(#g${i}-${W})`} />}
              <path d={d} fill="none" stroke={s.color ?? 'var(--olive)'} stroke-width={s.width ?? 2.5} stroke-linecap="round" stroke-dasharray={s.dashed ? '5 5' : undefined} />
              {s.dots !== false && pts.map(p => <circle cx={p[0]} cy={p[1]} r={pts.length > 30 ? 2 : 3.2} fill={s.color ?? 'var(--mint)'} />)}
            </g>
          )
        })}
        {(marks ?? []).map(m => <circle cx={sx(m.x)} cy={sy(m.y)} r={m.r ?? 4} fill={m.color} />)}
        {picked && (
          <g>
            <line x1={sx(picked.x)} x2={sx(picked.x)} y1={padT} y2={H - padB} stroke="rgba(62,68,42,0.35)" stroke-dasharray="3 3" />
            <circle cx={sx(picked.x)} cy={sy(picked.y)} r={6} fill="var(--gold)" stroke="#fff" stroke-width="2" />
          </g>
        )}
      </svg>
    </div>
  )
}

/** Simple vertical bars with labels under them. */
export function BarChart({ bars, height = 150, format = fmt, goal, highlight }: {
  bars: { label: string; value: number; color?: string }[]; height?: number; format?: (v: number) => string; goal?: number; highlight?: number
}) {
  const [ref, width] = useWidth()
  const max = Math.max(1e-9, goal ?? 0, ...bars.map(b => b.value))
  const padT = 18, padB = 20
  const n = bars.length || 1
  const slot = width / n
  const bw = Math.min(34, slot * 0.62)
  const sy = (v: number) => padT + (1 - v / max) * (height - padT - padB)
  return (
    <div ref={ref} style="width:100%">
      <svg width={width} height={height} style="display:block">
        {goal != null && goal > 0 && <line x1={0} x2={width} y1={sy(goal)} y2={sy(goal)} stroke="var(--gold)" stroke-dasharray="4 4" stroke-opacity="0.6" />}
        {bars.map((b, i) => {
          const x = i * slot + (slot - bw) / 2, y = sy(b.value)
          const on = highlight == null || highlight === i
          return (
            <g>
              <rect x={x} y={y} width={bw} height={Math.max(0, height - padB - y)} rx={Math.min(6, bw / 3)} fill={b.color ?? 'var(--olive)'} opacity={on ? 1 : 0.35} />
              {b.value > 0 && <text x={x + bw / 2} y={y - 4} font-size="10.5" text-anchor="middle" fill="rgba(29,29,27,0.6)" font-family="-apple-system,system-ui,sans-serif">{format(b.value)}</text>}
              <text x={Math.max(18, Math.min(width - 18, x + bw / 2))} y={height - 5} font-size="11" text-anchor="middle" fill="rgba(29,29,27,0.5)" font-family="-apple-system,system-ui,sans-serif">{b.label}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** 1M / 3M / 6M / 1Y / All. */
export type Range = '1M' | '3M' | '6M' | '1Y' | 'All'
export const ranges: Range[] = ['1M', '3M', '6M', '1Y', 'All']
export function rangeStart(r: Range): number {
  const d = new Date()
  if (r === '1M') d.setMonth(d.getMonth() - 1)
  else if (r === '3M') d.setMonth(d.getMonth() - 3)
  else if (r === '6M') d.setMonth(d.getMonth() - 6)
  else if (r === '1Y') d.setFullYear(d.getFullYear() - 1)
  else return -Infinity
  return d.getTime()
}

export function Legend({ items }: { items: { color: string; label: ComponentChildren; dot?: boolean }[] }) {
  return (
    <div class="hstack caption" style="gap:14px;margin-top:6px;flex-wrap:wrap">
      {items.map(i => (
        <span class="hstack" style="gap:6px">
          <span style={{ width: i.dot ? 8 : 16, height: i.dot ? 8 : 4, borderRadius: 4, background: i.color, display: 'inline-block' }} />{i.label}
        </span>
      ))}
    </div>
  )
}
