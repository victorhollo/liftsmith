// Dates, numbers and small helpers.

export const DAY = 86_400_000
export const HOUR = 3_600_000

export const now = () => Date.now()

export function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
export function addDays(t: number, n: number): number {
  const d = new Date(t)
  d.setDate(d.getDate() + n)
  return d.getTime()
}
/** Weeks start on Monday. */
export function weekStart(t: number): number {
  const d = new Date(startOfDay(t))
  const wd = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - wd)
  return d.getTime()
}
export function monthStart(t: number): number {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}
export function addMonths(t: number, n: number): number {
  const d = new Date(t)
  d.setMonth(d.getMonth() + n)
  return d.getTime()
}
export const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LONGDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "12 Mar" */
export const dayMonth = (t: number) => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}` }
/** "12 Mar 2026" */
export const dayMonthYear = (t: number) => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
/** "Mar" */
export const monthName = (t: number) => MONTHS[new Date(t).getMonth()]
export const monthYear = (t: number) => { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
export const weekdayShort = (t: number) => DAYS[new Date(t).getDay()]
export const weekdayLong = (t: number) => LONGDAYS[new Date(t).getDay()]
/** "Tue 12 Mar" */
export const shortDate = (t: number) => `${weekdayShort(t)} ${dayMonth(t)}`
/** "14:05" */
export const time = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` }
/** Today / Yesterday / Tue 12 Mar (or with year if not this year). */
export function relDay(t: number): string {
  const today = startOfDay(now())
  const day = startOfDay(t)
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  if (day === addDays(today, 1)) return 'Tomorrow'
  if (new Date(t).getFullYear() !== new Date().getFullYear()) return dayMonthYear(t)
  return shortDate(t)
}
/** For <input type="date">. */
export function toDateInput(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function fromDateInput(s: string, keepTimeOf?: number): number {
  const [y, m, d] = s.split('-').map(Number)
  const base = new Date(keepTimeOf ?? now())
  return new Date(y, m - 1, d, base.getHours(), base.getMinutes(), base.getSeconds()).getTime()
}
export function toTimeInput(t: number): string {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 0–1 decimals, like "82.5". */
export function fmt(n: number): string {
  if (!isFinite(n)) return '0'
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}
/** Up to `d` decimals, trailing zeros dropped. */
export function trim(n: number, d = 1): string {
  if (!isFinite(n)) return '0'
  const p = 10 ** d
  return String(Math.round(n * p) / p)
}
/** 12 345 with a thin space. */
export function thousands(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}
export const whole = (v: number) => (isFinite(v) ? Math.round(Math.max(-1e12, Math.min(1e12, v))) : 0)
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "45 min", "1 h 20 min". */
export function minutesText(min: number): string {
  const m = Math.round(min)
  if (m < 60) return `${m} min`
  return m % 60 === 0 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${m % 60} min`
}
/** "1:05:09" or "5:09". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

export function by<T>(key: (t: T) => number | string, desc = false) {
  return (a: T, b: T) => {
    const x = key(a), y = key(b)
    const c = x < y ? -1 : x > y ? 1 : 0
    return desc ? -c : c
  }
}
export function maxBy<T>(items: T[], key: (t: T) => number): T | undefined {
  let best: T | undefined, bv = -Infinity
  for (const i of items) { const v = key(i); if (v > bv) { bv = v; best = i } }
  return best
}
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const uniq = <T,>(xs: T[]) => [...new Set(xs)]

export function download(name: string, data: Blob) {
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Opens a file chooser and gives back the chosen file. */
export function pickFile(accept: string, capture?: boolean): Promise<File | null> {
  return new Promise(res => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    if (capture) input.setAttribute('capture', 'environment')
    input.onchange = () => res(input.files?.[0] ?? null)
    input.click()
  })
}

/** Shrinks a photo to fit `max` px and gives it back as a JPEG. */
export async function shrinkImage(file: Blob, max: number, quality = 0.8): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close?.()
  return new Promise(res => c.toBlob(b => res(b!), 'image/jpeg', quality))
}
export function blobToBase64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })
}
export function base64ToBlob(b64: string, type = 'image/jpeg'): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export function vibrate(ms = 10) { try { navigator.vibrate?.(ms) } catch { /* no vibration on iPhone */ } }
