// Bulk coach (is the weight going up at the planned pace?), the bulk goal sheet and nutrition trends.
import { useState } from 'preact/hooks'
import { S, update, useStore, memo, FoodEntry } from './model'
import {
  activityLevels, gainChoices, currentTargets, latestWeight, weeklyRate, verdict, strengthChange, weightChange, lifts, Targets,
} from './stats'
import { Macros, zero, add, scale, entryMacros } from './nutrition'
import { DAY, startOfDay, addDays, now, thousands, weekdayLong, weekdayShort, dayMonth, whole } from './util'
import { Icon, NavBar, Card, CardTitle, Seg, Stepper, openSheet, SheetHead, SheetBody, push, toast } from './ui'
import { BarChart } from './chart'

const signed = (v: number, digits: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(digits).replace('.', ',')
const num = (v: number, digits: number) => v.toFixed(digits).replace('.', ',')
const recentlyChanged = () => now() - S.settings.bulkAdjustDate * 1000 < 14 * DAY

// MARK: Bulk coach card (Progress tab)

export function BulkCoachCard() {
  useStore()
  const s = S.settings
  const points = memo('weightPoints', () => [...S.weights].sort((a, b) => a.date - b.date).map(w => ({ date: w.date, kg: w.kg })))
  const rate = weeklyRate(points)
  const v = verdict(rate, s.bulkGain)
  const targets = currentTargets()

  // Average calories on the days something was logged in the last 7 days.
  const from = addDays(startOfDay(now()), -7)
  const byDay = new Map<number, number>()
  for (const e of S.entries) if (e.date >= from) byDay.set(startOfDay(e.date), (byDay.get(startOfDay(e.date)) ?? 0) + e.kcal)
  const foodLine = byDay.size >= 2
    ? `You ate about ${thousands(whole([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size))} kcal a day on ${byDay.size} logged days (target ${thousands(targets.kcal)}).`
    : null

  const sc = strengthChange(lifts()), wc = weightChange(points)
  let strengthLine: { text: string; icon: string; cls: string } | null = null
  if (sc && wc != null) {
    const st = signed(sc.percent, 0) + '%', we = signed(wc, 1) + ' kg'
    if (wc > 0.5 && sc.percent < 2) strengthLine = { text: `Weight ${we} but strength ${st} in 8 weeks. Most of the gain may be fat. Push the weights harder.`, icon: 'alert', cls: 'gold' }
    else if (sc.percent >= 2 && wc >= 0.3) strengthLine = { text: `Strength ${st}, weight ${we} in 8 weeks. The weight is going into muscle.`, icon: 'zap', cls: 'olive' }
    else if (sc.percent >= 2) strengthLine = { text: `Strength ${st} but weight ${we} in 8 weeks. You are getting stronger without gaining. Eat more to grow.`, icon: 'zap', cls: 'gold' }
    else strengthLine = { text: `Strength ${st}, weight ${we} in 8 weeks.`, icon: 'zap', cls: 'sub' }
  }

  const apply = (delta: number) => {
    update(st => {
      st.settings.bulkAdjust = Math.max(-500, Math.min(500, st.settings.bulkAdjust + delta))
      st.settings.bulkAdjustDate = now() / 1000
    })
    toast(`Target changed by ${delta > 0 ? '+' : ''}${delta} kcal`)
  }
  const applyButton = (delta: number) => recentlyChanged()
    ? <p class="caption sub mt">You changed your target recently. Give it 2 weeks before changing it again.</p>
    : <button class="pill mt" onClick={() => apply(delta)}>Change my target by {delta > 0 ? '+' : ''}{delta} kcal</button>
  const line = (icon: string, text: string, cls: string) => (
    <div class="hstack" style="align-items:flex-start;gap:10px"><span class={cls}><Icon name={icon} size={20} /></span><span class="small">{text}</span></div>
  )

  return (
    <Card>
      <CardTitle right={<button class="iconbtn" onClick={openBulkGoal} aria-label="Bulk goal"><Icon name="target" /></button>}>Bulk coach</CardTitle>
      <div class="hstack" style="align-items:baseline;gap:6px;margin-bottom:10px">
        <span class="num" style="font-size:34px;font-weight:700">{rate == null ? '–' : signed(rate, 2)}</span>
        <span class="sub">kg a week</span>
        <span class="grow" />
        <span class="small sub">goal {num(s.bulkGain, 2)}</span>
      </div>
      {v.kind === 'needData' && line('scale', 'Weigh yourself 3 times a week, same time of day. After about 2 weeks I can tell you how the bulk is going.', 'gold')}
      {v.kind === 'onTrack' && line('check', 'Right on pace. Keep eating the same.', 'olive')}
      {v.kind === 'slow' && <>
        {line('arrowUp', (rate ?? 0) < -0.05 ? `Your weight is going down. For a bulk, eat about ${v.kcal} kcal more a day.` : `Gaining slower than planned. Eat about ${v.kcal} kcal more a day.`, 'gold')}
        {applyButton(v.kcal)}
      </>}
      {v.kind === 'fast' && <>
        {line('alert', `Gaining faster than planned. A lot of that will be fat. Eat about ${v.kcal} kcal less a day.`, 'gold')}
        {applyButton(-v.kcal)}
      </>}
      {foodLine && <div class="hstack caption sub mt" style="gap:6px;align-items:flex-start"><Icon name="utensils" size={14} /><span>{foodLine}</span></div>}
      {strengthLine && <div class={'hstack caption mt ' + strengthLine.cls} style="gap:6px;align-items:flex-start"><Icon name={strengthLine.icon} size={14} /><span>{strengthLine.text}</span></div>}
      {s.bulkAdjust !== 0 && <div class="hstack caption sub mt" style="gap:6px"><Icon name="sliders" size={14} /><span>Your target includes {s.bulkAdjust > 0 ? '+' : ''}{Math.round(s.bulkAdjust)} kcal from the coach.</span></div>}
    </Card>
  )
}

// MARK: Bulk goal sheet

export function openBulkGoal() {
  openSheet(close => <BulkGoal close={close} />, { full: true })
}
function BulkGoal({ close }: { close: () => void }) {
  useStore()
  const s = S.settings
  const t = currentTargets()
  const weight = latestWeight()
  const set = (fn: (st: typeof s) => void) => update(st => fn(st.settings))
  return (
    <>
      <SheetHead title="Bulk goal" right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        <Card>
          <div class="small sub">Your daily targets</div>
          <div class="num" style="font-size:34px;font-weight:700;margin:4px 0 10px">{thousands(t.kcal)} kcal</div>
          <div class="stat-grid">
            <div class="stat"><div class="v">{t.protein} g</div><div class="l">Protein</div></div>
            <div class="stat"><div class="v">{t.carbs} g</div><div class="l">Carbs</div></div>
            <div class="stat"><div class="v">{t.fat} g</div><div class="l">Fat</div></div>
          </div>
          <p class="caption sub mt">{weight == null
            ? 'No body weight logged yet, so this uses 75 kg. Log your weight on the Progress tab.'
            : `Based on your latest weight, ${num(weight, 1)} kg.`}</p>
        </Card>
        <div class="section-label">About you</div>
        <div class="list">
          <div class="formrow"><label>Sex</label><Seg options={['m', 'f'] as const} value={s.bulkMale ? 'm' : 'f'} onChange={v => set(x => { x.bulkMale = v === 'm' })} labels={v => (v === 'm' ? 'Male' : 'Female')} /></div>
          <div class="formrow"><label>Age: {s.bulkAge}</label><Stepper value={s.bulkAge} min={14} max={80} onChange={v => set(x => { x.bulkAge = v })} /></div>
          <div class="formrow"><label>Height: {s.bulkHeight} cm</label><Stepper value={s.bulkHeight} min={130} max={220} onChange={v => set(x => { x.bulkHeight = v })} /></div>
          <div class="formrow">
            <label>Activity</label>
            <select value={String(s.bulkActivity)} onChange={e => set(x => { x.bulkActivity = Number((e.target as HTMLSelectElement).value) })}>
              {activityLevels.map(([label, f]) => <option value={String(f)}>{label}</option>)}
            </select>
          </div>
        </div>
        <div class="section-label">Bulk speed</div>
        <div class="list">
          <div class="formrow">
            <label>Gain per week</label>
            <select value={String(s.bulkGain)} onChange={e => set(x => { x.bulkGain = Number((e.target as HTMLSelectElement).value) })}>
              {gainChoices.map(g => <option value={String(g)}>{num(g, 2)} kg</option>)}
            </select>
          </div>
          {s.bulkAdjust !== 0 && (
            <div class="formrow">
              <label>Your adjustment</label>
              <span class="sub">{s.bulkAdjust > 0 ? '+' : ''}{Math.round(s.bulkAdjust)} kcal</span>
              <button class="link" onClick={() => set(x => { x.bulkAdjust = 0 })}>Reset</button>
            </div>
          )}
        </div>
        <p class="caption sub" style="margin:0 4px">0.25-0.5 kg a week builds muscle with little fat. Faster gains are mostly fat. The coach on the Progress tab tells you when to eat more or less.</p>
      </SheetBody>
    </>
  )
}

// MARK: Nutrition trends

interface Day { date: number; m: Macros; logged: boolean; isToday: boolean }
interface Summary { counted: Day[]; window: number; average: Macros; proteinHits: number; best?: Day; worst?: Day }

/** `count` full days before today plus today itself, oldest first. */
function trendDays(entries: FoodEntry[], count: number): Day[] {
  const today = startOfDay(now())
  const byDay = new Map<number, Macros>()
  const from = addDays(today, -count)
  for (const e of entries) {
    if (e.date < from) continue
    const d = startOfDay(e.date)
    byDay.set(d, add(byDay.get(d) ?? zero(), entryMacros(e)))
  }
  const out: Day[] = []
  for (let back = count; back >= 0; back--) {
    const date = addDays(today, -back)
    const m = byDay.get(date) ?? zero()
    out.push({ date, m, logged: m.kcal > 0, isToday: back === 0 })
  }
  return out
}
function summarize(days: Day[], t: Targets): Summary {
  const counted = days.filter(d => d.logged && !d.isToday)
  const average = counted.length ? scale(counted.reduce((a, d) => add(a, d.m), zero()), 1 / counted.length) : zero()
  const gap = (d: Day) => Math.abs(d.m.kcal - t.kcal)
  let best: Day | undefined, worst: Day | undefined
  for (const d of counted) {
    if (!best || gap(d) < gap(best)) best = d
    if (!worst || gap(d) > gap(worst)) worst = d
  }
  return {
    counted, window: days.filter(d => !d.isToday).length, average,
    proteinHits: t.protein > 0 ? counted.filter(d => d.m.protein >= t.protein).length : 0, best, worst,
  }
}
function proteinStreak(days: Day[], t: Targets): number {
  if (t.protein <= 0) return 0
  let streak = 0
  for (const d of [...days].reverse()) {
    const hit = d.logged && d.m.protein >= t.protein
    if (d.isToday) { if (hit) streak++; continue }
    if (hit) streak++
    else break
  }
  return streak
}
const isWeekend = (t: number) => { const d = new Date(t).getDay(); return d === 0 || d === 6 }
function insight(s: Summary, t: Targets): string {
  if (!s.counted.length) return 'Log your meals for a few days and I will find patterns.'
  const avg = s.average.kcal, diff = avg - t.kcal
  const eaten = `${thousands(whole(avg))} kcal`
  if (Math.abs(diff) < t.kcal * 0.03) return `You average ${eaten}, right on your target.`
  const under = diff < 0
  let line = `You average ${eaten}, ${thousands(whole(Math.abs(diff)))} ${under ? 'under' : 'over'} target`
  const weekend = s.counted.filter(d => isWeekend(d.date)), weekday = s.counted.filter(d => !isWeekend(d.date))
  if (weekend.length >= 2 && weekday.length >= 3) {
    const mean = (l: Day[]) => l.reduce((a, d) => a + d.m.kcal, 0) / l.length
    const we = Math.abs(mean(weekend) - t.kcal), wd = Math.abs(mean(weekday) - t.kcal)
    const word = under ? 'the gap' : 'the overshoot'
    if (we - wd > t.kcal * 0.08) line += `; ${word} is biggest on weekends`
    else if (wd - we > t.kcal * 0.08) line += `; ${word} is biggest on weekdays`
  }
  return line + '.'
}
function weeklyText(days: Day[], t: Targets): string {
  const week = days.filter(d => !d.isToday).slice(-7)
  const s = summarize(week, t)
  const n = (v: number) => thousands(whole(v))
  const range = `${dayMonth(week[0]?.date ?? now())} - ${dayMonth(week[week.length - 1]?.date ?? now())}`
  const lines = [`My week of eating (${range})`, `Logged ${s.counted.length} of ${week.length} days`]
  if (s.counted.length) {
    const a = s.average
    lines.push(`Average a day: ${n(a.kcal)} kcal (target ${n(t.kcal)})`)
    lines.push(`Protein ${n(a.protein)} g, carbs ${n(a.carbs)} g, fat ${n(a.fat)} g`)
    lines.push(`Protein target (${n(t.protein)} g) reached on ${s.proteinHits} days`)
    if (s.best) lines.push(`Closest to target: ${weekdayLong(s.best.date)}, ${n(s.best.m.kcal)} kcal`)
  }
  lines.push('Made with Liftsmith')
  return lines.join('\n')
}

export function NutritionTrendsCard() {
  useStore()
  const t = currentTargets()
  const days = memo('trend7', () => trendDays(S.entries, 7))
  const s = summarize(days, t)
  return (
    <Card onClick={() => push(() => <NutritionTrends />)}>
      <CardTitle icon="bars" right={<Icon name="chevronRight" size={18} class="chev" />}>Nutrition trends</CardTitle>
      {!s.counted.length
        ? <p class="small sub">Log your meals in the Eat tab to see averages, streaks and patterns.</p>
        : (
          <div class="hstack" style="align-items:flex-end;gap:12px">
            <div class="grow">
              <div class="num" style="font-size:26px;font-weight:700">{thousands(whole(s.average.kcal))} kcal</div>
              <div class="caption sub">a day, last 7 days · {s.counted.length} of {s.window} logged</div>
            </div>
            <div style="width:120px">
              <BarChart height={56} format={() => ''} bars={days.map(d => ({ label: '', value: d.logged ? d.m.kcal : 0, color: d.isToday ? 'rgba(62,68,42,0.4)' : undefined }))} />
            </div>
          </div>
        )}
    </Card>
  )
}

function NutritionTrends() {
  useStore()
  const [range, setRange] = useState<7 | 30 | 90>(7)
  const t = currentTargets()
  const all = memo('trend90', () => trendDays(S.entries, 90))
  const shown = all.slice(-(range + 1))
  const s = summarize(shown, t)
  const a = s.average
  const streak = proteinStreak(all, t)
  const share = async () => {
    const text = weeklyText(all, t)
    try {
      if (navigator.share) await navigator.share({ title: 'My week of eating', text })
      else { await navigator.clipboard.writeText(text); toast('Copied') }
    } catch { /* cancelled */ }
  }
  // Bars: one per day; on 30/90 days only some get a label.
  const every = range === 7 ? 1 : range === 30 ? 7 : 28
  const bars = shown.map((d, i) => ({
    label: range === 7 ? weekdayShort(d.date).charAt(0) : (shown.length - 1 - i) % every === 0 ? dayMonth(d.date) : '',
    value: d.logged ? d.m.kcal : 0,
    color: d.isToday ? 'rgba(62,68,42,0.35)' : undefined,
  }))
  const split = (() => {
    const p = a.protein * 4, c = a.carbs * 4, f = a.fat * 9, tot = p + c + f
    if (tot <= 0) return []
    return [
      { name: 'Protein', share: p / tot, color: 'var(--olive)' },
      { name: 'Carbs', share: c / tot, color: 'var(--gold)' },
      { name: 'Fat', share: f / tot, color: '#9E8F66' },
    ]
  })()
  const tile = (label: string, avg: number, target: number, unit: string) => {
    const diff = avg - target, near = Math.abs(diff) <= target * 0.03
    return (
      <div class="stat" style="text-align:left">
        <div class="l">{label}</div>
        <div class="v">{thousands(whole(avg))} {unit}</div>
        <div class="caption">{near ? 'On target' : `${thousands(whole(Math.abs(diff)))} ${unit} ${diff < 0 ? 'under' : 'over'}`}</div>
        <div class="caption faint">target {thousands(whole(target))}</div>
      </div>
    )
  }
  const extreme = (title: string, note: string, d: Day, cls: string) => {
    const diff = d.m.kcal - t.kcal
    return (
      <div class="hstack" style="padding:6px 0">
        <div class="grow"><div class={cls}>{title} · {weekdayShort(d.date)} {dayMonth(d.date)}</div><div class="caption sub">{note}</div></div>
        <div style="text-align:right"><div class="small num">{thousands(whole(d.m.kcal))} kcal</div><div class="caption sub">{thousands(whole(Math.abs(diff)))} {diff < 0 ? 'under' : 'over'}</div></div>
      </div>
    )
  }
  return (
    <div class="screen with-bar">
      <NavBar title="Nutrition trends" />
      <Seg options={[7, 30, 90] as const} value={range} onChange={setRange} labels={v => `${v} days`} />
      <Card class="mt">{insight(s, t)}</Card>
      <Card>
        <CardTitle right={<span class="caption sub">{s.counted.length} of {s.window} days logged</span>}>Calories per day</CardTitle>
        <BarChart bars={bars} goal={t.kcal} height={170} format={v => (range === 7 && v > 0 ? thousands(whole(v)) : '')} />
        <div class="hstack caption gold mt" style="gap:6px"><span style="width:16px;height:2px;background:var(--gold);display:inline-block" />Target {thousands(t.kcal)} kcal</div>
        <p class="caption sub mt">Empty days are left blank and don't count. Today is shown faded and counted from tomorrow.</p>
      </Card>
      {s.counted.length > 0 && <>
        <Card>
          <CardTitle>Daily average</CardTitle>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            {tile('Calories', a.kcal, t.kcal, 'kcal')}
            {tile('Protein', a.protein, t.protein, 'g')}
            {tile('Carbs', a.carbs, t.carbs, 'g')}
            {tile('Fat', a.fat, t.fat, 'g')}
          </div>
        </Card>
        <Card>
          <CardTitle>Where your calories come from</CardTitle>
          <div class="hstack" style="gap:20px">
            <Donut parts={split} />
            <div class="vstack grow" style="gap:10px">
              {split.map(p => (
                <div class="hstack" style="gap:8px">
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: p.color, display: 'inline-block' }} />
                  <span class="small grow">{p.name}</span>
                  <span class="small num">{Math.round(p.share * 100)} %</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
        <Card>
          <CardTitle>Protein target ({thousands(t.protein)} g)</CardTitle>
          <div class="hstack" style="gap:10px">
            <div class="stat grow" style="text-align:left"><div class="v">{s.proteinHits} of {s.counted.length}</div><div class="l">days reached</div></div>
            <div class="stat grow" style="text-align:left"><div class="v">{streak}</div><div class="l">{streak === 1 ? 'day streak' : 'days streak'}</div></div>
          </div>
        </Card>
        <Card>
          <CardTitle>Best and worst day</CardTitle>
          {s.best && extreme('Best', 'closest to target', s.best, 'olive')}
          {s.worst && s.worst.date !== s.best?.date && extreme('Worst', 'furthest from target', s.worst, 'gold')}
        </Card>
      </>}
      <button class="btn secondary" onClick={share}><Icon name="share" size={18} />Share last 7 days</button>
    </div>
  )
}

function Donut({ parts }: { parts: { share: number; color: string }[] }) {
  const size = 110, r = 42, sw = 16, c = 2 * Math.PI * r
  let at = 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style="transform:rotate(-90deg)">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.06)" stroke-width={sw} />
      {parts.map(p => {
        const len = Math.max(0, p.share * c - 2)
        const el = <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} stroke-width={sw} stroke-dasharray={`${len} ${c}`} stroke-dashoffset={-at} />
        at += p.share * c
        return el
      })}
    </svg>
  )
}

