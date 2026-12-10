// Shared pieces: icons, navigation, sheets, dialogs, wheels, toggles.
import { ComponentChildren, JSX } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import * as L from 'lucide-preact'

// MARK: Icons

const icons: Record<string, any> = {
  dumbbell: L.Dumbbell, flame: L.Flame, medal: L.Medal, crown: L.Crown, calendar: L.Calendar, 'calendar-check': L.CalendarCheck,
  star: L.Star, trophy: L.Trophy, weight: L.Weight, mountain: L.Mountain, activity: L.Activity, 'user-check': L.UserCheck,
  sunrise: L.Sunrise, moon: L.Moon, sun: L.Sun, timer: L.Timer, map: L.Map, footprints: L.Footprints, carrot: L.Carrot,
  plus: L.Plus, minus: L.Minus, check: L.Check, x: L.X, chevronLeft: L.ChevronLeft, chevronRight: L.ChevronRight,
  chevronDown: L.ChevronDown, chevronUp: L.ChevronUp, more: L.Ellipsis, settings: L.Settings, trash: L.Trash2, edit: L.Pencil,
  search: L.Search, play: L.Play, pause: L.Pause, skip: L.SkipForward, bell: L.Bell, bellOff: L.BellOff, chart: L.ChartLine,
  bars: L.ChartColumn, list: L.List, book: L.BookOpen, utensils: L.Utensils, heart: L.Heart, heartFill: L.Heart,
  camera: L.Camera, image: L.Image, barcode: L.ScanBarcode, sparkles: L.Sparkles, droplet: L.Droplet, scale: L.Scale,
  ruler: L.Ruler, copy: L.Copy, share: L.Share, download: L.Download, upload: L.Upload, clock: L.Clock, info: L.Info,
  link: L.Link2, unlink: L.Unlink, arrowUp: L.ArrowUp, arrowDown: L.ArrowDown, swap: L.ArrowLeftRight, note: L.StickyNote,
  grip: L.GripVertical, refresh: L.RefreshCw, cart: L.ShoppingCart, chef: L.ChefHat, blender: L.CupSoda, target: L.Target,
  zap: L.Zap, history: L.History, rotate: L.RotateCcw, flag: L.Flag, gauge: L.Gauge, layers: L.Layers, shuffle: L.Shuffle,
  wand: L.WandSparkles, leaf: L.Leaf, home: L.House, filter: L.Funnel, key: L.KeyRound, lock: L.Lock, alert: L.TriangleAlert,
  trend: L.TrendingUp, trendDown: L.TrendingDown, flat: L.ChartNoAxesCombined, egg: L.Egg, apple: L.Apple, coffee: L.Coffee,
  pie: L.ChartPie, body: L.PersonStanding, rosette: L.Award, smartphone: L.Smartphone, square: L.SquarePlus, eye: L.Eye,
  scaleUp: L.Maximize2, hourglass: L.Hourglass, mic: L.Mic, type: L.Type, cup: L.GlassWater, sliders: L.SlidersHorizontal, circleDots: L.CircleDot,
}
// Filled glyphs drawn after the iPhone app's SF Symbols, where Lucide has no close match.
const gearPath = (() => {
  const teeth = 8, c = 12, ro = 11, ri = 8.6, pts: string[] = []
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, w = Math.PI / teeth
    for (const [r, t] of [[ri, a - w * 0.62], [ro, a - w * 0.34], [ro, a + w * 0.34], [ri, a + w * 0.62]] as const)
      pts.push(`${(c + r * Math.cos(t)).toFixed(2)} ${(c + r * Math.sin(t)).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z M12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2Z`
})()
const glyphs: Record<string, (size: number, cls?: string) => JSX.Element> = {
  trayDown: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4.5H6.5a2.5 2.5 0 0 0-2.5 2.5v10.5A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V7a2.5 2.5 0 0 0-2.5-2.5H16" /><path d="M12 3v11M8.2 10.4 12 14.2l3.8-3.8" /></svg>,
  circlePlusFill: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor" /><path d="M12 7v10M7 12h10" stroke="var(--card)" stroke-width="2.2" stroke-linecap="round" /></svg>,
  ellipsisCircle: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor" opacity="0.18" /><circle cx="7.4" cy="12" r="1.5" fill="currentColor" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="16.6" cy="12" r="1.5" fill="currentColor" /></svg>,
  checkCircleFill: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor" /><path d="M7.4 12.4l3.1 3.1 6.2-6.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>,
  circleOutline: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.9" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>,
  gearFill: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><path d={gearPath} fill="currentColor" fill-rule="evenodd" /></svg>,
  boltHeart: (size, cls) => (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 21.2C6.4 17 2.5 13.6 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.3 5.1 5.3 0 4.7-3.9 8.1-9.5 12.3Z" fill="currentColor" />
      <path d="M13.2 6.6 8.6 13h3.1l-1 4.6 4.7-6.5h-3.1l.9-4.5Z" fill="var(--card)" />
    </svg>
  ),
  playFill: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><path d="M7 4.6v14.8c0 .8.9 1.3 1.6.9l12-7.4c.6-.4.6-1.4 0-1.8l-12-7.4C7.9 3.3 7 3.8 7 4.6Z" fill="currentColor" /></svg>,
  flameFill: (size, cls) => <svg class={cls} width={size} height={size} viewBox="0 0 24 24"><path d="M12.2 2.2c.4 3-1 4.6-2.6 6.3C8 10.3 6.4 12.1 6.4 15c0 3.6 2.6 6.4 5.8 6.4s5.6-2.6 5.6-6.1c0-2.6-1.2-4.3-2.3-5.6-.2 1.4-.9 2.5-2 3 .5-3.3-.1-7.5-1.3-10.5Zm-.1 11.5c.9 1.1 2.2 2.2 2.2 4 0 1.3-1 2.3-2.2 2.3s-2.3-1-2.3-2.4c0-1.6 1.2-2.6 2.3-3.9Z" fill="currentColor" fill-rule="evenodd" /></svg>,
}
export function Icon({ name, size = 20, class: cls, fill, stroke = 2 }: { name: string; size?: number; class?: string; fill?: string; stroke?: number }) {
  const g = glyphs[name]
  if (g) return g(size, cls)
  const C = icons[name] ?? L.Circle
  return <C size={size} class={cls} fill={fill ?? 'none'} strokeWidth={stroke} />
}

// MARK: Overlays (sheets, menus, dialogs, toasts)

type Overlay = { id: number; node: () => JSX.Element }
let overlays: Overlay[] = []
let overlayId = 0
const overlayListeners = new Set<() => void>()
const changed = () => overlayListeners.forEach(l => l())
function addOverlay(node: () => JSX.Element): () => void {
  const id = ++overlayId
  overlays = [...overlays, { id, node }]
  changed()
  return () => { overlays = overlays.filter(o => o.id !== id); changed() }
}
export function Overlays() {
  const [, set] = useState(0)
  useEffect(() => {
    const l = () => set(v => v + 1)
    overlayListeners.add(l)
    return () => { overlayListeners.delete(l) }
  }, [])
  return <>{overlays.map(o => <OverlayItem key={o.id} node={o.node} />)}</>
}
function OverlayItem({ node }: { node: () => JSX.Element }) { return node() }

export interface SheetOptions { full?: boolean; onClose?: () => void }
/** Opens a bottom sheet. The render function gets `close`. */
export function openSheet(render: (close: () => void) => JSX.Element, opts: SheetOptions = {}): () => void {
  let remove = () => {}
  const close = () => { remove(); opts.onClose?.() }
  remove = addOverlay(() => (
    <>
      <div class="backdrop" onClick={close} />
      <div class={'sheet' + (opts.full ? ' full' : '')}>
        <div class="grab" />
        <SheetHost render={() => render(close)} />
      </div>
    </>
  ))
  return close
}
function SheetHost({ render }: { render: () => JSX.Element }) { return render() }

export function SheetHead({ title, left, right }: { title?: ComponentChildren; left?: ComponentChildren; right?: ComponentChildren }) {
  return (
    <div class="sheet-head">
      <div class="side">{left}</div>
      <div class="title ellipsis">{title}</div>
      <div class="side right">{right}</div>
    </div>
  )
}
export function SheetBody({ children }: { children: ComponentChildren }) {
  return <div class="sheet-body">{children}</div>
}

export interface Action { label: string; danger?: boolean; run: () => void }
export function actionSheet(o: { title?: string; message?: string; actions: Action[] }) {
  let remove = () => {}
  remove = addOverlay(() => (
    <>
      <div class="backdrop" style="z-index:60" onClick={() => remove()} />
      <div class="actions">
        <div class="group">
          {(o.title || o.message) && <div class="head">{o.title && <b>{o.title}</b>}{o.message}</div>}
          {o.actions.map(a => <button class={a.danger ? 'danger' : ''} onClick={() => { remove(); a.run() }}>{a.label}</button>)}
        </div>
        <button class="cancel" onClick={() => remove()}>Cancel</button>
      </div>
    </>
  ))
}

export function confirmDialog(o: { title: string; message?: string; ok?: string; danger?: boolean; cancel?: string }): Promise<boolean> {
  return new Promise(res => {
    let remove = () => {}
    const done = (v: boolean) => { remove(); res(v) }
    remove = addOverlay(() => (
      <>
        <div class="backdrop" style="z-index:60" onClick={() => done(false)} />
        <div class="dialog">
          <div class="body"><b>{o.title}</b>{o.message && <p>{o.message}</p>}</div>
          <div class="btns">
            <button onClick={() => done(false)}>{o.cancel ?? 'Cancel'}</button>
            <button class={o.danger ? 'danger strong' : 'strong'} onClick={() => done(true)}>{o.ok ?? 'OK'}</button>
          </div>
        </div>
      </>
    ))
  })
}
/** A dialog with any number of buttons; resolves to the index pressed (or -1). */
export function choiceDialog(o: { title: string; message?: string; buttons: { label: string; danger?: boolean; strong?: boolean }[] }): Promise<number> {
  return new Promise(res => {
    let remove = () => {}
    const done = (v: number) => { remove(); res(v) }
    remove = addOverlay(() => (
      <>
        <div class="backdrop" style="z-index:60" onClick={() => done(-1)} />
        <div class="dialog">
          <div class="body"><b>{o.title}</b>{o.message && <p>{o.message}</p>}</div>
          <div class="btns stack">
            {o.buttons.map((b, i) => <button class={(b.danger ? 'danger ' : '') + (b.strong ? 'strong' : '')} onClick={() => done(i)}>{b.label}</button>)}
          </div>
        </div>
      </>
    ))
  })
}
export function alertDialog(title: string, message?: string): Promise<void> {
  return new Promise(res => {
    let remove = () => {}
    const done = () => { remove(); res() }
    remove = addOverlay(() => (
      <>
        <div class="backdrop" style="z-index:60" onClick={done} />
        <div class="dialog">
          <div class="body"><b>{title}</b>{message && <p>{message}</p>}</div>
          <div class="btns"><button class="strong" onClick={done}>OK</button></div>
        </div>
      </>
    ))
  })
}
export function promptDialog(o: { title: string; message?: string; value?: string; placeholder?: string; ok?: string; numeric?: boolean }): Promise<string | null> {
  return new Promise(res => {
    let remove = () => {}
    let value = o.value ?? ''
    const done = (v: string | null) => { remove(); res(v) }
    remove = addOverlay(() => (
      <>
        <div class="backdrop" style="z-index:60" onClick={() => done(null)} />
        <div class="dialog">
          <div class="body">
            <b>{o.title}</b>{o.message && <p>{o.message}</p>}
            <AutoFocusInput value={value} placeholder={o.placeholder} numeric={o.numeric} onInput={v => (value = v)} onEnter={() => done(value)} />
          </div>
          <div class="btns">
            <button onClick={() => done(null)}>Cancel</button>
            <button class="strong" onClick={() => done(value)}>{o.ok ?? 'OK'}</button>
          </div>
        </div>
      </>
    ))
  })
}
function AutoFocusInput({ value, placeholder, numeric, onInput, onEnter }: { value: string; placeholder?: string; numeric?: boolean; onInput: (v: string) => void; onEnter: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { setTimeout(() => { ref.current?.focus(); ref.current?.select() }, 50) }, [])
  return <input ref={ref} class="field" defaultValue={value} placeholder={placeholder} inputMode={numeric ? 'decimal' : undefined}
    onInput={e => onInput((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') onEnter() }} />
}

let toastRemove: (() => void) | null = null
export function toast(text: string, ms = 2200) {
  toastRemove?.()
  const remove = addOverlay(() => <div class="toast">{text}</div>)
  toastRemove = remove
  setTimeout(() => { remove(); if (toastRemove === remove) toastRemove = null }, ms)
}

// MARK: Navigation (one stack of screens per tab)

export type Tab = 'workout' | 'progress' | 'exercises' | 'eat'
export interface Screen { key: string; render: () => JSX.Element }
const stacks: Record<Tab, Screen[]> = { workout: [], progress: [], exercises: [], eat: [] }
let currentTab: Tab = 'workout'
const navListeners = new Set<() => void>()
const navChanged = () => navListeners.forEach(l => l())
export function useNav() {
  const [, set] = useState(0)
  useEffect(() => {
    const l = () => set(v => v + 1)
    navListeners.add(l)
    return () => { navListeners.delete(l) }
  }, [])
  return { tab: currentTab, stack: stacks[currentTab] }
}
let screenKey = 0
export function push(render: () => JSX.Element, tab: Tab = currentTab) {
  stacks[tab].push({ key: 's' + ++screenKey, render })
  history.pushState({ depth: stacks[tab].length }, '')
  window.scrollTo(0, 0)
  navChanged()
}
export function pop() {
  if (stacks[currentTab].length) history.back()
}
function popNow() {
  if (stacks[currentTab].length) { stacks[currentTab].pop(); navChanged() }
}
window.addEventListener('popstate', () => popNow())
export function setTab(tab: Tab) {
  if (tab === currentTab) {
    // Tapping the tab again goes back to its first screen.
    const n = stacks[tab].length
    if (n) { stacks[tab] = []; navChanged(); history.go(-n) }
    return
  }
  currentTab = tab
  window.scrollTo(0, 0)
  navChanged()
}
export const getTab = () => currentTab
export function popToRoot() {
  const n = stacks[currentTab].length
  if (n) { stacks[currentTab] = []; navChanged(); history.go(-n) }
}

export function NavBar({ title, back = true, left, right }: { title?: ComponentChildren; back?: boolean | string; left?: ComponentChildren; right?: ComponentChildren }) {
  return (
    <div class="navbar">
      <div class="side">
        {left ?? (back && <button class="navbtn round" onClick={pop} aria-label="Back"><Icon name="chevronLeft" size={24} stroke={2.2} /></button>)}
      </div>
      <div class="title">{title}</div>
      <div class="side right">{right}</div>
    </div>
  )
}
/** The top of a tab's first screen: a centred title, or none, with round glass buttons. */
export function TopBar({ title, left, right }: { title?: ComponentChildren; left?: ComponentChildren; right?: ComponentChildren }) {
  return (
    <div class="topbar">
      <div class="side">{left}</div>
      <div class="title">{title}</div>
      <div class="side right">{right}</div>
    </div>
  )
}

// MARK: Controls

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button class={'toggle' + (on ? ' on' : '')} role="switch" aria-checked={on} onClick={() => onChange(!on)} />
}
export function Stepper({ value, onChange, min = -Infinity, max = Infinity, step = 1, format, bare }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; bare?: boolean }) {
  return (
    <span class="stepper">
      <button onClick={() => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000))} disabled={value <= min} aria-label="Less"><Icon name="minus" size={20} stroke={2.2} /></button>
      {bare ? <span class="sep" /> : <span class="num">{format ? format(value) : value}</span>}
      <button onClick={() => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000))} disabled={value >= max} aria-label="More"><Icon name="plus" size={20} stroke={2.2} /></button>
    </span>
  )
}
export function Seg<T extends string | number>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: (v: T) => string }) {
  return (
    <div class="seg">
      {options.map(o => <button class={o === value ? 'on' : ''} onClick={() => onChange(o)}>{labels ? labels(o) : String(o)}</button>)}
    </div>
  )
}
export function SearchField({ value, onInput, placeholder = 'Search', autoFocus }: { value: string; onInput: (v: string) => void; placeholder?: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (autoFocus) setTimeout(() => ref.current?.focus(), 250) }, [])
  return (
    <div class="search">
      <Icon name="search" size={18} />
      <input ref={ref} value={value} placeholder={placeholder} onInput={e => onInput((e.target as HTMLInputElement).value)} enterKeyHint="search" />
      {value && <button onClick={() => onInput('')}><Icon name="x" size={16} /></button>}
    </div>
  )
}
export function Card({ children, class: cls, onClick }: { children: ComponentChildren; class?: string; onClick?: () => void }) {
  return <div class={'card ' + (cls ?? '')} onClick={onClick}>{children}</div>
}
export function CardTitle({ icon, children, right }: { icon?: string; children: ComponentChildren; right?: ComponentChildren }) {
  return <div class="card-title">{icon && <Icon name={icon} size={19} class="olive" />}<span class="grow">{children}</span>{right}</div>
}
export function Row({ children, onClick, chevron }: { children: ComponentChildren; onClick?: () => void; chevron?: boolean }) {
  const inner = <>{children}{chevron && <Icon name="chevronRight" size={18} class="chev" />}</>
  return onClick ? <button class="row" onClick={onClick}>{inner}</button> : <div class="row">{inner}</div>
}

export function Ring({ value, size = 120, stroke = 12, color = 'var(--olive)', track = 'rgba(0,0,0,0.07)', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ComponentChildren }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div class="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style="transform:rotate(-90deg)">
        {color.startsWith('url(#oliveGradient') && (
          <defs><linearGradient id="oliveGradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3E442A" /><stop offset="1" stop-color="#656D4A" /></linearGradient></defs>
        )}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} stroke-width={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} stroke-width={stroke} stroke-linecap="round"
          stroke-dasharray={`${c * v} ${c}`} style="transition:stroke-dasharray .4s" />
      </svg>
      <div class="inner">{children}</div>
    </div>
  )
}
export function Bar({ value, color }: { value: number; color?: string }) {
  return <div class="bar-track"><div class="bar-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></div>
}

/** A scrolling wheel like the iPhone picker. */
export function Wheel<T>({ values, index, onChange, format, label }: { values: T[]; index: number; onChange: (i: number) => void; format: (v: T) => string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(index)
  const settling = useRef<number | undefined>()
  const ignore = useRef(false)
  const pending = useRef<number | null>(null)
  // A new value from outside: draw the rows around it first, then scroll there
  // (scroll snapping only lands on rows that are drawn).
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (Math.round(el.scrollTop / 40) !== index) {
      ignore.current = true
      pending.current = index
      setShown(index)
    }
  }, [index, values.length])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || pending.current == null || shown !== pending.current) return
    el.scrollTop = pending.current * 40
    pending.current = null
    setTimeout(() => { ignore.current = false }, 60)
  })
  const onScroll = () => {
    const el = ref.current
    if (!el || ignore.current) return
    const i = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / 40)))
    if (i !== shown) setShown(i)
    clearTimeout(settling.current)
    settling.current = window.setTimeout(() => { if (i !== index) onChange(i) }, 90)
  }
  // Only the rows near the visible part are drawn, so long lists (0–500 kg) stay quick.
  const from = Math.max(0, shown - 30), to = Math.min(values.length, shown + 31)
  return (
    <div style="width:100%;max-width:140px">
      {label && <div class="wheel-label">{label}</div>}
      <div style="position:relative">
      <div class="wheel-band" />
      <div class="wheel" ref={ref} onScroll={onScroll}>
        <div class="pad" />
        <div style={{ height: from * 40 }} />
        {values.slice(from, to).map((v, k) => {
          const i = from + k
          return <div class={'item' + (i === shown ? ' on' : '')} onClick={() => { ref.current?.scrollTo({ top: i * 40, behavior: 'smooth' }) }}>{format(v)}</div>
        })}
        <div style={{ height: (values.length - to) * 40 }} />
        <div class="pad" />
      </div>
      </div>
    </div>
  )
}

/** Redraws every `ms` milliseconds (for clocks and timers). */
export function useTick(ms = 1000) {
  const [, set] = useState(0)
  useEffect(() => {
    const t = setInterval(() => set(v => v + 1), ms)
    return () => clearInterval(t)
  }, [ms])
}

/** Number input that keeps what you type until you leave it. */
export function NumInput({ value, onChange, decimals = 1, class: cls, placeholder, min = 0, max = 99999, wide }: { value: number; onChange: (v: number) => void; decimals?: number; class?: string; placeholder?: string; min?: number; max?: number; wide?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? (value === 0 && placeholder ? '' : String(Math.round(value * 10 ** decimals) / 10 ** decimals))
  return (
    <input class={cls} inputMode={decimals > 0 ? 'decimal' : 'numeric'} value={shown} placeholder={placeholder} style={wide ? 'width:100%' : undefined}
      onFocus={e => (e.target as HTMLInputElement).select()}
      onInput={e => {
        const t = (e.target as HTMLInputElement).value
        setText(t)
        const v = Number(t.replace(',', '.'))
        if (t.trim() !== '' && isFinite(v)) onChange(Math.max(min, Math.min(max, v)))
        else if (t.trim() === '') onChange(0)
      }}
      onBlur={() => setText(null)} />
  )
}

/** A button that also notices a long press (for hold-and-drag), like the iPhone app's template cards. */
export function HoldButton({ onTap, onHold, children, class: cls, style }: { onTap: () => void; onHold: (e: PointerEvent) => void; children: ComponentChildren; class?: string; style?: string }) {
  const t = useRef<{ timer: number; held: boolean; x: number; y: number } | null>(null)
  const down = (e: PointerEvent) => {
    const ev = e
    const state = { timer: 0, held: false, x: e.clientX, y: e.clientY }
    state.timer = window.setTimeout(() => {
      state.held = true
      navigator.vibrate?.(10)
      const block = (te: TouchEvent) => te.preventDefault()
      document.addEventListener('touchmove', block, { passive: false })
      const done = () => { document.removeEventListener('touchmove', block); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done) }
      window.addEventListener('pointerup', done)
      window.addEventListener('pointercancel', done)
      onHold(ev)
    }, 380)
    t.current = state
  }
  const moveTo = (e: PointerEvent) => {
    const s = t.current
    if (s && !s.held && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) { clearTimeout(s.timer); t.current = null }
  }
  const up = () => { const s = t.current; if (s) clearTimeout(s.timer) }
  const click = () => { const s = t.current; t.current = null; if (!s?.held) onTap() }
  return (
    <button class={'holdable ' + (cls ?? '')} style={style} onPointerDown={e => down(e as unknown as PointerEvent)} onPointerMove={e => moveTo(e as unknown as PointerEvent)}
      onPointerUp={up} onPointerCancel={up} onClick={click} onContextMenu={e => e.preventDefault()}>
      {children}
    </button>
  )
}

/** Hold-and-drag reordering for a vertical list. `onMove(from, to)` is called on drop. */
export function useReorder(count: number, onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<{ index: number; dy: number; over: number } | null>(null)
  const refs = useRef<(HTMLElement | null)[]>([])
  const start = (index: number, e: PointerEvent) => {
    e.preventDefault()
    const y0 = e.clientY
    const heights = refs.current.map(el => el?.getBoundingClientRect().height ?? 56)
    const move = (ev: PointerEvent) => {
      const dy = ev.clientY - y0
      let over = index, acc = 0
      if (dy > 0) { for (let i = index + 1; i < count; i++) { acc += heights[i]; if (dy > acc - heights[i] / 2) over = i } }
      else { for (let i = index - 1; i >= 0; i--) { acc -= heights[i]; if (dy < acc + heights[i] / 2) over = i } }
      setDrag({ index, dy, over })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setDrag(d => { if (d && d.over !== d.index) onMove(d.index, d.over); return null })
    }
    setDrag({ index, dy: 0, over: index })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const style = (i: number): JSX.CSSProperties | undefined => {
    if (!drag) return undefined
    if (i === drag.index) return { transform: `translateY(${drag.dy}px)`, zIndex: 5, position: 'relative' }
    const h = refs.current[drag.index]?.getBoundingClientRect().height ?? 56
    if (drag.index < drag.over && i > drag.index && i <= drag.over) return { transform: `translateY(${-h}px)`, transition: 'transform .15s' }
    if (drag.index > drag.over && i < drag.index && i >= drag.over) return { transform: `translateY(${h}px)`, transition: 'transform .15s' }
    return { transition: 'transform .15s' }
  }
  return { drag, start, style, ref: (i: number) => (el: HTMLElement | null) => { refs.current[i] = el } }
}
export function move<T>(list: T[], from: number, to: number): T[] {
  const a = [...list]
  const [x] = a.splice(from, 1)
  a.splice(to, 0, x)
  return a
}
