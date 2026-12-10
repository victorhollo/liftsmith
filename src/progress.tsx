// Progress tab: level, history, coach, badges, charts, muscle map, body weight, measurements, photos and records.
import { useEffect, useState } from 'preact/hooks'
import {
  S, Workout, WSet, Template, TItem, ID, update, useStore, newId, exOf, isCardio, counts, finishedWorkouts, memo,
  putPhoto, getPhoto, deletePhoto, PhotoData,
} from './model'
import {
  allMuscles, recoveryMuscles, totalXP, level, levelTitle, weekStreak, weekStats, totalVolume, durationMin, muscleSets, recovery,
  recoveryWait, lifts, Lift, strength, thin, badges, Badge, badgeProgress, badgeProgressText, setsFor, exercisesOf,
  placeSet, normalizeSupersets, recomputePRs, updatePR, supersetTags, warmupPlanOf, duration, pace, setText,
} from './stats'
import {
  DAY, now, startOfDay, addDays, weekStart, monthStart, addMonths, monthName, dayMonth, dayMonthYear, weekdayLong,
  time, longDateTime, fmt, fixed, thousands, plural, pickFile, shrinkImage, by,
} from './util'
import {
  Icon, NavBar, TopBar, Card, CardTitle, Seg, Bar, Wheel, openSheet, SheetHead, SheetBody, actionSheet, confirmDialog, promptDialog,
  alertDialog, push, pop,
} from './ui'
import { LineChart, BarChart, Range, ranges, rangeStart } from './chart'
import { BulkCoachCard, NutritionTrendsCard } from './coach'
import { ExerciseDetail } from './exercises'
import { openSetEditor, openExercisePicker } from './workout'
import { forgetWorkouts } from './backup'
import body from './data/body.json'

export function ProgressTab() {
  useStore()
  return (
    <div class="screen">
      <TopBar right={<button class="navbtn round" onClick={() => push(() => <History />)} aria-label="Workout history"><Icon name="clock" size={22} /></button>} />
      <h1 class="bigtitle">Progress</h1>
      <LevelCard />
      <Card onClick={() => push(() => <History />)}>
        <div class="hstack">
          <Icon name="clock" class="olive" />
          <span class="grow">Workout history</span>
          <span class="sub">{finishedWorkouts().length}</span>
          <Icon name="chevronRight" size={18} class="chev" />
        </div>
      </Card>
      <BulkCoachCard />
      <NutritionTrendsCard />
      <BadgesCard />
      <WeekSummaryCard />
      <StrengthProgressCard />
      <WeeklyVolumeCard />
      <ConsistencyCard />
      <MuscleMapCard />
      <MuscleSplitCard />
      <WeightCard />
      <MeasurementsCard />
      <PhotosCard />
      <RecordsCard />
    </div>
  )
}

// MARK: Level and streak

function LevelCard() {
  const xp = totalXP()
  const lv = level(xp)
  const streak = weekStreak()
  return (
    <Card>
      <div class="hstack" style="gap:14px">
        <div class="num" style="width:58px;height:58px;border-radius:50%;background:var(--olive);color:var(--card);display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;box-shadow:0 4px 12px rgba(62,68,42,0.35)">{lv.level}</div>
        <div class="grow">
          <div style="font-size:20px">{levelTitle(lv.level)}</div>
          <div class="caption">{thousands(lv.into)} / {thousands(lv.need)} XP to next level</div>
        </div>
        <div class="center">
          <div class="gold"><Icon name="flame" size={26} fill="currentColor" /></div>
          <div class="caption" style="color:var(--text)">{streak} wk</div>
        </div>
      </div>
      <div style="margin:14px 0 10px"><Bar value={lv.into / Math.max(lv.need, 1)} /></div>
      <div class="hstack caption">
        <span class="grow">{plural(finishedWorkouts().length, 'workout', 'workouts')}</span>
        <span>Earn XP for every set, workout and PR</span>
      </div>
    </Card>
  )
}

// MARK: Badges

export function BadgeIcon({ b, size = 56, title = false }: { b: Badge; size?: number; title?: boolean }) {
  const on = b.unlockedAt != null
  const p = badgeProgress(b)
  const r = size / 2 - 2.5, c = 2 * Math.PI * r
  return (
    <div class={'badge' + (on ? ' on' : '')}>
      <div class="circle" style={{ width: size, height: size }}>
        {!on && p > 0 && (
          <svg class="ring" width={size} height={size} style="transform:rotate(-90deg)">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round" stroke-dasharray={`${c * p} ${c}`} />
          </svg>
        )}
        <Icon name={b.icon} size={Math.round(size * 0.4)} />
      </div>
      {title && <div style={{ color: on ? 'var(--text)' : 'var(--sub)', minHeight: 28 }}>{b.title}</div>}
    </div>
  )
}

function BadgesCard() {
  const all = badges()
  const earned = all.filter(b => b.unlockedAt != null).sort(by(b => b.unlockedAt ?? 0, true))
  const next = all.filter(b => b.unlockedAt == null).sort(by(b => badgeProgress(b), true))
  return (
    <Card>
      <CardTitle icon="rosette" right={<span class="caption">{earned.length} of {all.length}</span>}>Badges</CardTitle>
      <div class="badge-grid">
        {[...earned, ...next].slice(0, 8).map(b => <button onClick={() => openBadge(b)}><BadgeIcon b={b} title /></button>)}
      </div>
      <button class="pill plain mt" onClick={openAllBadges}>See all badges</button>
    </Card>
  )
}
function openBadge(b: Badge) {
  openSheet(close => (
    <SheetBody>
      <div class="center" style="padding:16px 0 4px">
        <div style="display:flex;justify-content:center"><BadgeIcon b={b} size={96} /></div>
        <h2 style="font-size:24px;margin-top:12px">{b.title}</h2>
        <p class="sub small" style="margin:6px 0 12px">{b.detail}</p>
        {b.unlockedAt != null
          ? <div class="hstack olive small" style="justify-content:center;gap:6px"><Icon name="check" size={16} />Earned {dayMonthYear(b.unlockedAt)}</div>
          : <><div style="margin:0 30px 6px"><Bar value={badgeProgress(b)} color="var(--gold)" /></div><div class="caption">{badgeProgressText(b)}</div></>}
      </div>
      <button class="btn mt" onClick={close}>Done</button>
    </SheetBody>
  ))
}
function openAllBadges() {
  openSheet(close => {
    const all = badges()
    const section = (title: string, items: Badge[]) => items.length > 0 && (
      <>
        <h3 style="font-size:20px;margin:6px 0 12px">{title}</h3>
        <div class="badge-grid mb">
          {items.map(b => (
            <button onClick={() => openBadge(b)} style="display:flex;flex-direction:column;align-items:center;gap:2px">
              <BadgeIcon b={b} title />
              <span class="faint" style="font-size:10px">{b.unlockedAt != null ? dayMonth(b.unlockedAt) : badgeProgressText(b)}</span>
            </button>
          ))}
        </div>
      </>
    )
    return (
      <>
        <SheetHead title="Badges" right={<button class="navbtn strong" onClick={close}>Done</button>} />
        <SheetBody>
          {section('Earned', all.filter(b => b.unlockedAt != null))}
          {section('Still to earn', all.filter(b => b.unlockedAt == null).sort(by(b => badgeProgress(b), true)))}
        </SheetBody>
      </>
    )
  }, { full: true })
}

// MARK: This week

function WeekSummaryCard() {
  const start = weekStart(now())
  const nowW = weekStats(start)
  // Same part of last week, so Tuesday is compared with last Monday–Tuesday.
  const before = weekStats(addDays(start, -7), now() - start)
  const tile = (label: string, value: string, a: number, b: number) => {
    let change = <span class="caption faint">–</span>
    if (b > 0) {
      const pct = Math.round((a - b) / b * 100)
      change = pct === 0
        ? <span class="caption">Same</span>
        : <span class={'caption hstack ' + (pct > 0 ? 'olive' : 'gold')} style="gap:3px"><Icon name={pct > 0 ? 'trend' : 'trendDown'} size={13} />{pct > 0 ? '+' : ''}{pct}%</span>
    }
    return (
      <div class="stat" style="text-align:left">
        <div class="l">{label}</div>
        <div class="v">{value}</div>
        {change}
      </div>
    )
  }
  return (
    <Card>
      <CardTitle right={<span class="caption">vs same time last week</span>}>This week</CardTitle>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        {tile('Workouts', String(nowW.workouts), nowW.workouts, before.workouts)}
        {tile('Working sets', String(nowW.sets), nowW.sets, before.sets)}
        {tile('Volume', `${thousands(Math.round(nowW.volume))} kg`, nowW.volume, before.volume)}
        {tile('Time', `${Math.round(nowW.minutes)} min`, nowW.minutes, before.minutes)}
      </div>
    </Card>
  )
}

// MARK: Strength progress

const palette = ['#3E442A', '#7F4F24', '#8C9E5C', '#5C7390', '#B3543D', '#80527A']
const MAX_LIFTS = 6
function chosenLifts(all: Lift[]): Lift[] {
  const out: Lift[] = []
  for (const name of S.settings.strengthLifts ?? []) {
    if (out.length >= MAX_LIFTS) break
    const match = all.find(l => l.ex.name === name)
    if (match && !out.includes(match)) out.push(match)
  }
  return out.length ? out : all.slice(0, 4)
}

function StrengthProgressCard() {
  const [range, setRange] = useState<Range>('3M')
  const all = lifts()
  const top = chosenLifts(all)
  const from = rangeStart(range)
  const lines = top.map((l, i) => {
    const shown = thin(l.points.filter(p => p.date >= from), 60, p => p.date, p => p.oneRM)
    const base = shown[0]?.oneRM ?? 0
    const pts = base > 0 ? shown.map(p => ({ x: p.date, y: (p.oneRM / base - 1) * 100 })) : []
    return { lift: l, color: palette[i % palette.length], pts, change: pts.length >= 2 ? pts[pts.length - 1].y : null }
  })
  const drawn = lines.filter(l => l.pts.length >= 2)
  const xs = drawn.flatMap(l => l.pts.map(p => p.x))
  const x0 = Math.min(...xs), x1 = Math.max(...xs)
  return (
    <Card>
      <CardTitle right={<span class="caption">est. max, % change</span>}>Strength progress</CardTitle>
      {top.length === 0
        ? <p class="small sub">Log a few sessions of a weighted exercise to see how your strength grows.</p>
        : <>
          {drawn.length === 0
            ? <p class="small sub mb">Not enough sessions in this time span yet.</p>
            : <LineChart height={190} yFormat={v => `${Math.round(v)}%`}
                series={[
                  ...drawn.map(l => ({ points: l.pts, color: l.color, width: 2.5 })),
                  { points: [{ x: x0, y: 0 }, { x: x1, y: 0 }], color: 'rgba(29,29,27,0.3)', dashed: true, width: 1 },
                ]}
                marks={drawn.map(l => ({ ...l.pts[l.pts.length - 1], color: l.color, r: 4 }))} />}
          <div class="mt"><Seg options={ranges} value={range} onChange={setRange} /></div>
          <div class="mt">
            {lines.map((l, i) => (
              <button class="hstack" style={{ width: '100%', gap: 10, padding: '10px 0', borderTop: i ? '0.5px solid var(--line)' : 'none' }} onClick={() => push(() => <ExerciseDetail id={l.lift.ex.id} />)}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: l.color, flexShrink: 0 }} />
                <span class="small grow ellipsis" style="font-size:15px">{l.lift.ex.name}</span>
                <span class="num" style="font-weight:700;font-size:15px">{Math.round(strength(l.lift.points)?.current ?? 0)} kg</span>
                <span class={'caption ' + (l.change == null ? 'faint' : l.change > 0 ? 'olive' : l.change < 0 ? 'gold' : '')} style="min-width:40px;text-align:right">
                  {l.change == null ? '–' : Math.round(l.change) === 0 ? '±0%' : `${l.change > 0 ? '+' : ''}${Math.round(l.change)}%`}
                </span>
                <Icon name="chevronRight" size={16} class="chev" />
              </button>
            ))}
          </div>
          {all.length > 1 && <button class="link hstack small mt" style="gap:6px;font-size:15px" onClick={openLiftChooser}><Icon name="sliders" size={16} />Choose lifts</button>}
        </>}
    </Card>
  )
}
function openLiftChooser() {
  openSheet(close => <LiftChooser close={close} />, { full: true })
}
function LiftChooser({ close }: { close: () => void }) {
  useStore()
  const all = lifts()
  const chosen = chosenLifts(all)
  const full = chosen.length >= MAX_LIFTS
  const toggle = (l: Lift) => {
    let next = [...chosen]
    const i = next.indexOf(l)
    if (i >= 0) { if (next.length <= 1) return; next.splice(i, 1) }
    else if (next.length < MAX_LIFTS) next.push(l)
    update(s => { s.settings.strengthLifts = next.map(x => x.ex.name) })
  }
  return (
    <>
      <SheetHead title="Choose lifts" right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        <div class="list">
          {all.map(l => {
            const i = chosen.indexOf(l)
            const off = i < 0 && full
            return (
              <button class="row" disabled={off} style={{ opacity: off ? 0.4 : 1 }} onClick={() => toggle(l)}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: i >= 0 ? palette[i % palette.length] : 'transparent', flexShrink: 0 }} />
                <span class="grow">
                  <div class="ellipsis" style="font-size:15px">{l.ex.name}</div>
                  <div class="caption">{plural(l.points.length, 'session', 'sessions')}</div>
                </span>
                <span class={i >= 0 ? 'olive' : 'faint'}><Icon name={i >= 0 ? 'check' : 'circleDots'} size={22} /></span>
              </button>
            )
          })}
        </div>
        <p class="caption" style="margin:-6px 4px 14px">{full ? 'Up to 6 on the chart' : 'Most-trained first. Pick up to 6.'}</p>
        <div class="list"><button class="row link" onClick={() => update(s => { s.settings.strengthLifts = null })}>Reset to top 4</button></div>
      </SheetBody>
    </>
  )
}

// MARK: Weekly volume

function WeeklyVolumeCard() {
  const thisWeek = weekStart(now())
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, -(11 - i) * 7))
  const stats = weeks.map(w => weekStats(w))
  const active = stats.filter(s => s.volume > 0)
  const avg = active.reduce((t, s) => t + s.volume, 0) / Math.max(active.length, 1)
  const short = (v: number) => (v <= 0 ? '' : v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))
  return (
    <Card>
      <CardTitle right={<span class="caption">avg {thousands(Math.round(avg))} kg</span>}>Weekly volume</CardTitle>
      <BarChart height={150} format={short} goal={avg > 0 ? avg : undefined}
        bars={weeks.map((w, i) => ({ label: i % 3 === 0 ? dayMonth(w) : '', value: stats[i].volume, color: i === 11 ? 'var(--gold)' : undefined }))} />
      <div class="caption mt">Workouts per week</div>
      <div style="display:grid;grid-template-columns:repeat(12,1fr);text-align:center;margin-top:4px">
        {stats.map(s => <span class="caption num" style={{ color: s.workouts ? 'var(--text)' : 'var(--faint)' }}>{s.workouts}</span>)}
      </div>
    </Card>
  )
}

// MARK: Training calendar

function ConsistencyCard() {
  const weeks = 16
  const first = addDays(weekStart(now()), -(weeks - 1) * 7)
  const today = startOfDay(now())
  const perDay = new Map<number, number>()
  for (const w of finishedWorkouts()) {
    if (w.startedAt < first) continue
    const d = startOfDay(w.startedAt)
    perDay.set(d, (perDay.get(d) ?? 0) + Math.max(1, w.sets.filter(counts).length))
  }
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i))
  return (
    <Card>
      <CardTitle right={<span class="caption">{perDay.size} days in {weeks} weeks</span>}>Training calendar</CardTitle>
      <div class="calendar">
        {days.map(d => {
          const sets = perDay.get(d) ?? 0
          const bg = d > today ? 'transparent' : sets === 0 ? 'rgba(0,0,0,0.06)' : `rgba(62,68,42,${0.3 + Math.min(0.7, sets / 25)})`
          return <div title={dayMonth(d)} style={{ background: bg, boxShadow: d === today ? 'inset 0 0 0 1.5px var(--gold)' : 'none' }} />
        })}
      </div>
      <div class="hstack caption" style="gap:5px;margin-top:10px;justify-content:flex-end">
        Less
        {[0, 0.35, 0.6, 1].map(o => <span style={{ width: 11, height: 11, borderRadius: 2, display: 'inline-block', background: o === 0 ? 'rgba(0,0,0,0.06)' : `rgba(62,68,42,${o})` }} />)}
        More
      </div>
    </Card>
  )
}

// MARK: Muscle map

type BodyPart = [string | null, number, string, string]
const bodyData = body as unknown as { aspect: number; front: BodyPart[]; back: BodyPart[] }

function Figure({ parts, heat, recovering }: { parts: BodyPart[]; heat: Record<string, number>; recovering: boolean }) {
  const h = 1000 / bodyData.aspect
  return (
    <svg viewBox={`0 0 1000 ${h}`} style="width:100%;height:auto;display:block">
      {parts.map(([muscle, kind, color, d]) => {
        const v = muscle ? Math.max(0, Math.min(1, heat[muscle] ?? 0)) : 0
        let fill = color, opacity = 1
        if (kind === 1) fill = 'var(--card)'
        else if (kind === 2 && v > 0) { fill = recovering ? 'var(--gold)' : 'var(--olive)'; opacity = 0.35 + v * 0.65 }
        return <path d={d} fill={fill} fill-opacity={opacity} style="transition:fill-opacity .5s" />
      })}
    </svg>
  )
}

function MuscleMapCard() {
  const [mode, setMode] = useState<'week' | 'rest'>('week')
  const rest = mode === 'rest'
  const sets = muscleSets(7)
  const rec = recovery()
  const heat: Record<string, number> = {}
  if (rest) for (const m of recoveryMuscles) heat[m] = rec[m]?.left ?? 0
  else for (const m of allMuscles) heat[m] = Math.min(1, (sets[m] ?? 0) / 12)
  const lagging = allMuscles.filter(m => !sets[m])
  const fresh = recoveryMuscles.filter(m => rec[m]?.readyAt == null)
  return (
    <Card>
      <CardTitle right={<div style="width:200px"><Seg options={['week', 'rest'] as const} value={mode} onChange={setMode} labels={v => (v === 'week' ? 'Last 7 days' : 'Recovery')} /></div>}>Muscle map</CardTitle>
      <div class="hstack" style="gap:12px;max-width:320px;margin:0 auto 12px;align-items:flex-start">
        <div class="grow center"><Figure parts={bodyData.front} heat={heat} recovering={rest} /><div class="caption" style="letter-spacing:1.5px;margin-top:6px">FRONT</div></div>
        <div class="grow center"><Figure parts={bodyData.back} heat={heat} recovering={rest} /><div class="caption" style="letter-spacing:1.5px;margin-top:6px">BACK</div></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px">
        {(rest ? recoveryMuscles : allMuscles).map(m => {
          const n = sets[m] ?? 0, r = rec[m]
          const lit = rest ? r?.readyAt != null : n > 0
          return (
            <div class="hstack" style="gap:6px;padding:7px 9px;border-radius:999px;background:rgba(0,0,0,0.05)">
              <span style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, background: lit ? (rest ? 'var(--gold)' : 'var(--olive)') : 'rgba(0,0,0,0.2)' }} />
              <span class="caption grow ellipsis" style="color:var(--text)">{m}</span>
              <span class={'caption ' + (lit && rest ? 'gold' : '')}>{rest ? (r ? recoveryWait(r) : 'Ready') : n}</span>
            </div>
          )
        })}
      </div>
      {rest
        ? <div class="hstack caption olive mt" style="gap:6px;align-items:flex-start"><Icon name={fresh.length ? 'zap' : 'moon'} size={14} />
            <span>{fresh.length ? `Ready to train: ${fresh.join(', ')}` : 'Everything is still recovering. A rest day helps you grow.'}</span></div>
        : lagging.length > 0 && finishedWorkouts().length > 0 &&
          <div class="hstack caption gold mt" style="gap:6px;align-items:flex-start"><Icon name="alert" size={14} /><span>Needs attention: {lagging.join(', ')}</span></div>}
    </Card>
  )
}

function MuscleSplitCard() {
  const c = muscleSets(30)
  const rows = allMuscles.map(m => [m, c[m] ?? 0] as const)
  const total = rows.reduce((t, r) => t + r[1], 0)
  const most = Math.max(1, ...rows.map(r => r[1]))
  return (
    <Card>
      <CardTitle right={<span class="caption">sets · last 30 days</span>}>Muscle split</CardTitle>
      {total === 0
        ? <p class="small sub">Finish a workout to see how your training is spread.</p>
        : rows.map(([m, n]) => (
          <div class="hstack" style="gap:10px;margin:7px 0">
            <span class="small" style="width:76px;font-size:14px">{m}</span>
            <div class="grow"><Bar value={n / most} color={n ? undefined : 'transparent'} /></div>
            <span class="caption num" style="width:62px;text-align:right">{n === 0 ? '–' : `${n} · ${Math.round(n / total * 100)}%`}</span>
          </div>
        ))}
    </Card>
  )
}

// MARK: Body weight

const sortedWeights = () => memo('weightsSorted', () => [...S.weights].sort(by(w => w.date)))

function WeightCard() {
  const ws = sortedWeights()
  const last = ws[ws.length - 1]
  const prev = ws[ws.length - 2]
  const monthAgo = addDays(now(), -30)
  const old = [...ws].reverse().find(w => w.date <= monthAgo)
  const shown = thin(ws, 120, w => w.date, () => 0)
  const lo = Math.min(...ws.map(w => w.kg)), hi = Math.max(...ws.map(w => w.kg))
  const sign = (d: number) => `${d >= 0 ? '+' : ''}${fmt(d)}`
  return (
    <Card>
      <CardTitle right={<>
        {ws.length > 0 && <button class="iconbtn" onClick={openWeightLog} aria-label="Weight log"><Icon name="list" /></button>}
        <button class="pill" onClick={() => openLogWeight()}><Icon name="plus" size={16} />Log weight</button>
      </>}>Body weight</CardTitle>
      {last && (
        <div class="mb">
          <div class="hstack" style="align-items:baseline;gap:8px">
            <span class="num" style="font-size:34px;font-weight:700">{fmt(last.kg)} kg</span>
            {prev && <span class={'small ' + (last.kg - prev.kg > 0 ? 'gold' : 'olive')} style="font-size:15px">{sign(last.kg - prev.kg)} kg since last</span>}
          </div>
          {old && <div class="caption">{sign(last.kg - old.kg)} kg in 30 days</div>}
        </div>
      )}
      {ws.length >= 2
        ? <LineChart height={150} floor={lo - Math.max((hi - lo) * 0.15, 0.5)} ceiling={hi + Math.max((hi - lo) * 0.1, 0.5)}
            series={[{ points: shown.map(w => ({ x: w.date, y: w.kg })), color: 'var(--olive)', area: true, dots: true }]} />
        : <p class="small sub">Log your weight at least twice to see a chart.</p>}
    </Card>
  )
}

export function openLogWeight() {
  openSheet(close => <LogWeight close={close} />)
}
function LogWeight({ close }: { close: () => void }) {
  const values = Array.from({ length: 2201 }, (_, i) => 300 + i)
  const start = Math.round((sortedWeights().slice(-1)[0]?.kg ?? 75) * 10)
  const [i, setI] = useState(Math.max(0, Math.min(values.length - 1, start - 300)))
  const [saved, setSaved] = useState(false)
  const save = () => {
    if (saved) return
    setSaved(true)
    update(s => { s.weights.push({ id: newId(), date: now(), kg: values[i] / 10 }) })
    close()
  }
  return (
    <SheetBody>
      <h3 class="center" style="font-size:19px;margin:8px 0 12px">Body weight</h3>
      <div class="wheels"><Wheel values={values} index={i} onChange={setI} format={v => fixed(v / 10, 1)} label="kg" /></div>
      <button class="btn mt" onClick={save}>Save</button>
    </SheetBody>
  )
}
function openWeightLog() {
  openSheet(close => <WeightLog close={close} />, { full: true })
}
function WeightLog({ close }: { close: () => void }) {
  useStore()
  const ws = [...sortedWeights()].reverse()
  const remove = async (id: ID, kg: number, date: number) => {
    if (await confirmDialog({ title: 'Delete this entry?', message: `${fmt(kg)} kg on ${dayMonthYear(date)}`, ok: 'Delete', danger: true }))
      update(s => { s.weights = s.weights.filter(w => w.id !== id) })
  }
  return (
    <>
      <SheetHead title="Weight log" right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        {ws.length === 0
          ? <div class="empty">No entries</div>
          : <div class="list">
            {ws.map(w => (
              <div class="row">
                <span class="grow">{dayMonthYear(w.date)}</span>
                <b class="num">{fmt(w.kg)} kg</b>
                <button class="iconbtn" onClick={() => remove(w.id, w.kg, w.date)} aria-label="Delete"><Icon name="trash" size={18} class="red" /></button>
              </div>
            ))}
          </div>}
      </SheetBody>
    </>
  )
}

// MARK: Body measurements

const parts = ['Arm', 'Chest', 'Waist', 'Thigh']
const entriesOf = (part: string) => S.measurements.filter(m => m.part === part).sort(by(m => m.date))
function measureChange(part: string): number | null {
  const list = entriesOf(part)
  const last = list[list.length - 1]
  if (!last || list.length < 2) return null
  const monthAgo = addDays(now(), -30)
  const base = [...list].reverse().find(m => m.date <= monthAgo) ?? list[0]
  return last.cm - base.cm
}

function MeasurementsCard() {
  const any = S.measurements.length > 0
  const arm = measureChange('Arm'), waist = measureChange('Waist')
  let insight: string | null = null
  if (arm != null && waist != null) {
    if (waist > 1.5 && waist > arm * 2) insight = 'Your waist is growing faster than your arm. Slow the bulk a little.'
    else if (arm > 0 && waist <= 1) insight = 'Arm up, waist steady: that is the bulk working.'
  }
  return (
    <Card>
      <CardTitle right={<button class="pill" onClick={openLogMeasurements}><Icon name="plus" size={16} />Log</button>}>Body measurements</CardTitle>
      {!any
        ? <p class="small sub">Measure your arm, chest, waist and thigh every 2 weeks. If the arm grows and the waist doesn't, the bulk is working.</p>
        : <>
          {parts.map(p => {
            const list = entriesOf(p)
            const last = list[list.length - 1]
            if (!last) return null
            const d = measureChange(p)
            const cls = d == null ? '' : p === 'Waist' ? (d > 1 ? 'gold' : 'sub') : d > 0 ? 'olive' : 'sub'
            return (
              <button class="hstack" style="width:100%;gap:10px;padding:8px 0" onClick={() => openMeasurementHistory(p)}>
                <span class="grow" style="font-size:15px">{p}</span>
                {d != null && <span class={'caption ' + cls}>{d >= 0 ? '+' : ''}{fmt(d)} cm</span>}
                <span class="num" style="font-size:15px">{fmt(last.cm)} cm</span>
                <Icon name="chevronRight" size={14} class="chev" />
              </button>
            )
          })}
          {insight && <p class="caption mt">{insight}</p>}
        </>}
    </Card>
  )
}
function openLogMeasurements() {
  openSheet(close => <LogMeasurements close={close} />)
}
function LogMeasurements({ close }: { close: () => void }) {
  const [text, setText] = useState<Record<string, string>>({})
  const value = (p: string) => Number((text[p] ?? '').replace(',', '.'))
  const ok = parts.some(p => value(p) > 0)
  const save = () => {
    update(s => {
      for (const p of parts) {
        const v = value(p)
        if (v > 0 && v < 400) s.measurements.push({ id: newId(), date: now(), part: p, cm: v })
      }
    })
    close()
  }
  return (
    <SheetBody>
      <h3 style="font-size:24px;margin:8px 0 4px">Log measurements</h3>
      <p class="small sub mb" style="font-size:15px">Fill in only what you measured today.</p>
      <div class="list">
        {parts.map(p => {
          const last = entriesOf(p).slice(-1)[0]
          return (
            <div class="formrow">
              <label>{p}</label>
              <input inputMode="decimal" placeholder={last ? fmt(last.cm) : '0'} value={text[p] ?? ''}
                onInput={e => { const v = (e.target as HTMLInputElement).value; setText(t => ({ ...t, [p]: v })) }} />
              <span class="sub">cm</span>
            </div>
          )
        })}
      </div>
      <button class="btn" disabled={!ok} onClick={save}>Save</button>
    </SheetBody>
  )
}
function openMeasurementHistory(part: string) {
  openSheet(close => <MeasurementHistory part={part} close={close} />, { full: true })
}
function MeasurementHistory({ part, close }: { part: string; close: () => void }) {
  useStore()
  const items = entriesOf(part)
  const remove = async (id: ID) => {
    if (await confirmDialog({ title: 'Delete this entry?', ok: 'Delete', danger: true }))
      update(s => { s.measurements = s.measurements.filter(m => m.id !== id) })
  }
  return (
    <>
      <SheetHead title={part} right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        {items.length > 1 && <Card><LineChart height={160} series={[{ points: items.map(m => ({ x: m.date, y: m.cm })), color: 'var(--olive)', dots: true }]} /></Card>}
        <div class="section-label">Log</div>
        <div class="list">
          {[...items].reverse().map(m => (
            <div class="row">
              <span class="grow">{dayMonthYear(m.date)}</span>
              <span class="num">{fmt(m.cm)} cm</span>
              <button class="iconbtn" onClick={() => remove(m.id)} aria-label="Delete"><Icon name="trash" size={18} class="red" /></button>
            </div>
          ))}
        </div>
      </SheetBody>
    </>
  )
}

// MARK: Progress photos

const urls = new Map<string, string>()
function usePhotoURL(id: ID, kind: keyof PhotoData): string {
  const key = `${id}:${kind}`
  const [url, setUrl] = useState(urls.get(key) ?? '')
  useEffect(() => {
    if (urls.has(key)) { setUrl(urls.get(key)!); return }
    let live = true
    getPhoto(id).then(d => {
      if (!d) return
      const u = URL.createObjectURL(d[kind])
      urls.set(key, u)
      if (live) setUrl(u)
    }).catch(() => {})
    return () => { live = false }
  }, [key])
  return url
}
function PhotoImg({ id, kind, style }: { id: ID; kind: keyof PhotoData; style?: string }) {
  const url = usePhotoURL(id, kind)
  return url ? <img src={url} style={style} alt="" /> : <div class="ph" style={style} />
}

function PhotosCard() {
  const [busy, setBusy] = useState(false)
  const photos = [...S.photos].sort(by(p => p.date, true))
  const add = async () => {
    const file = await pickFile('image/*')
    if (!file) return
    setBusy(true)
    try {
      const [image, thumb] = await Promise.all([shrinkImage(file, 1600, 0.8), shrinkImage(file, 300, 0.7)])
      const id = newId()
      await putPhoto(id, { image, thumb })
      update(s => { s.photos.push({ id, date: now() }) })
    } catch (e) {
      alertDialog("Couldn't add that photo", String(e))
    } finally { setBusy(false) }
  }
  return (
    <Card>
      <CardTitle right={<>{busy && <span class="spinner" />}<button class="pill" onClick={add} disabled={busy}><Icon name="plus" size={16} />Add</button></>}>Progress photos</CardTitle>
      {photos.length === 0
        ? <p class="small sub">Add a photo every few weeks and compare how you've changed.</p>
        : <>
          <div class="chips" style="gap:10px">
            {photos.map(p => (
              <button onClick={() => openPhoto(p.id, p.date)} style="flex-shrink:0;text-align:center">
                <PhotoImg id={p.id} kind="thumb" style="width:90px;height:120px;object-fit:cover;border-radius:10px;display:block;background:var(--fill)" />
                <div class="caption" style="font-size:11px;margin-top:4px">{dayMonth(p.date)}</div>
              </button>
            ))}
          </div>
          {photos.length >= 2 && <button class="link hstack mt" style="gap:6px;font-size:15px" onClick={() => openCompare(photos[photos.length - 1], photos[0])}><Icon name="layers" size={16} />Compare first and latest</button>}
        </>}
    </Card>
  )
}
function openPhoto(id: ID, date: number) {
  openSheet(close => {
    const del = async () => {
      if (!(await confirmDialog({ title: 'Delete this photo?', ok: 'Delete', danger: true }))) return
      close()
      update(s => { s.photos = s.photos.filter(p => p.id !== id) })
      deletePhoto(id).catch(() => {})
    }
    return (
      <>
        <SheetHead title={dayMonthYear(date)} right={<button class="navbtn strong" onClick={close}>Done</button>} />
        <SheetBody>
          <PhotoImg id={id} kind="image" style="width:100%;max-height:65vh;object-fit:contain;border-radius:14px;display:block;min-height:200px" />
          <button class="btn danger mt" onClick={del}><Icon name="trash" size={18} />Delete photo</button>
        </SheetBody>
      </>
    )
  }, { full: true })
}
function openCompare(first: { id: ID; date: number }, latest: { id: ID; date: number }) {
  const days = Math.round((startOfDay(latest.date) - startOfDay(first.date)) / DAY)
  openSheet(close => (
    <>
      <SheetHead title="Then and now" right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        <p class="center sub small mb" style="font-size:15px">{plural(days, 'day', 'days')} apart</p>
        <div class="hstack" style="gap:10px;align-items:flex-start">
          {[first, latest].map(p => (
            <div class="grow center">
              <PhotoImg id={p.id} kind="image" style="width:100%;object-fit:contain;border-radius:12px;display:block;min-height:120px" />
              <div class="caption mt">{dayMonthYear(p.date)}</div>
            </div>
          ))}
        </div>
      </SheetBody>
    </>
  ), { full: true })
}

// MARK: Personal records

function RecordsCard() {
  const prs = memo('prSets', () => finishedWorkouts().flatMap(w => w.sets.filter(s => s.isPR).map(s => ({ s, date: w.startedAt }))))
  const recent = [...prs].sort(by(p => p.date, true)).slice(0, 5)
  const thisMonth = monthStart(now())
  const months = Array.from({ length: 6 }, (_, i) => addMonths(thisMonth, -(5 - i)))
  const countsPer = months.map((m, i) => {
    const end = i === 5 ? Infinity : months[i + 1]
    return prs.filter(p => p.date >= m && p.date < end).length
  })
  return (
    <Card>
      <CardTitle icon="trophy">Recent personal records</CardTitle>
      {prs.length > 0 && <BarChart height={110} format={v => (v > 0 ? String(v) : '')} bars={months.map((m, i) => ({ label: monthName(m), value: countsPer[i], color: 'var(--gold)' }))} />}
      {recent.length === 0
        ? <p class="small sub">Beat your best on any exercise and it shows up here.</p>
        : recent.map(({ s, date }) => (
          <div class="hstack" style="padding:6px 0">
            <div class="grow"><div style="font-size:15px">{exOf(s.ex)?.name ?? 'Exercise'}</div><div class="caption">{dayMonth(date)}</div></div>
            <span style="font-size:15px">{setText(exOf(s.ex), s.weight, s.reps, s.distance)}</span>
          </div>
        ))}
    </Card>
  )
}

// MARK: History

function History() {
  useStore()
  const list = [...finishedWorkouts()].reverse()
  const menu = (w: Workout) => actionSheet({
    title: `${weekdayLong(w.startedAt)} ${dayMonth(w.startedAt)}`,
    actions: [
      { label: 'Open', run: () => push(() => <WorkoutDetail id={w.id} />) },
      { label: 'Delete workout', danger: true, run: () => deleteWorkout(w) },
    ],
  })
  return (
    <div class="screen with-bar">
      <NavBar title="History" />
      {list.length === 0
        ? <div class="empty"><Icon name="clock" size={40} /><h3 style="margin-top:10px;color:var(--text)">No workouts yet</h3><p class="small">Finished workouts show up here.</p></div>
        : <div class="list">
          {list.map(w => {
            const prs = w.sets.filter(s => s.isPR).length
            return (
              <div class="row" style="padding-right:4px">
                <button class="grow" onClick={() => push(() => <WorkoutDetail id={w.id} />)}>
                  <div class="hstack" style="gap:8px">
                    <span>{weekdayLong(w.startedAt)} {dayMonth(w.startedAt)}</span>
                    {prs > 0 && <span class="gold hstack caption" style="gap:2px;color:var(--gold)"><Icon name="trophy" size={13} fill="currentColor" />{prs}</span>}
                  </div>
                  {w.name !== 'Workout' && <div style="font-size:15px">{w.name}</div>}
                  <div class="caption">{plural(exercisesOf(w).length, 'exercise', 'exercises')} · {thousands(Math.round(totalVolume(w)))} kg · {Math.round(durationMin(w))} min</div>
                </button>
                <button class="iconbtn" onClick={() => menu(w)} aria-label="More"><Icon name="more" /></button>
              </div>
            )
          })}
        </div>}
    </div>
  )
}

async function deleteWorkout(w: Workout, after?: () => void) {
  if (!(await confirmDialog({ title: 'Delete this workout?', message: "This can't be undone.", ok: 'Delete', danger: true }))) return
  after?.()
  update(s => {
    forgetWorkouts([w])
    s.workouts = s.workouts.filter(x => x.id !== w.id)
    recomputePRs()
  })
}

/** A finished workout. Everything can be edited: sets, exercises, name and notes. */
function WorkoutDetail({ id }: { id: ID }) {
  useStore()
  const w = S.workouts.find(x => x.id === id)
  // Edited weights can change which sets are records: mark them again when leaving.
  useEffect(() => () => { if (S.workouts.some(x => x.id === id)) update(() => recomputePRs()) }, [])
  if (!w) return <div class="screen with-bar"><NavBar title="Workout" /><div class="empty">This workout was deleted.</div></div>
  const tags = supersetTags(w)
  const rename = async () => {
    const v = await promptDialog({ title: 'Rename workout', value: w.name, placeholder: 'Name', ok: 'Save' })
    const name = v?.trim()
    if (name) update(() => { w.name = name })
  }
  const saveTemplate = async () => {
    const v = await promptDialog({ title: 'Save as template', value: w.name === 'Workout' ? `${weekdayLong(w.startedAt)} workout` : w.name, placeholder: 'Name', ok: 'Save' })
    const name = v?.trim()
    if (!name) return
    update(s => {
      const items: TItem[] = []
      exercisesOf(w).forEach((ex, index) => {
        const all = setsFor(w, ex)
        const done = all.filter(counts)
        const last = done[done.length - 1]
        if (!last) return
        items.push({ order: index, ex, sets: done.length, reps: last.reps, weight: last.weight, warmups: warmupPlanOf(all.filter(x => x.isDone)), superset: all[0]?.superset ?? 0 })
      })
      const t: Template = { id: newId(), name, position: Math.max(-1, ...s.templates.map(x => x.position)) + 1, items }
      s.templates.push(t)
    })
    alertDialog('Template saved', 'Find it on the Workout tab.')
  }
  const addSet = (ex: ID) => update(() => {
    const e = exOf(ex)
    const prev = setsFor(w, ex).pop()
    const set: WSet = {
      id: newId(), ex, order: 0, reps: prev?.reps ?? (e?.isTimed || isCardio(e) ? (isCardio(e) ? 1200 : 30) : 8), weight: prev?.weight ?? 0,
      isDone: true, isPR: false, isWarmup: false, distance: prev?.distance ?? 0, superset: prev?.superset ?? 0,
    }
    placeSet(w, set, prev)
  })
  const addExercise = () => openExercisePicker(e => addSet(e.id))
  return (
    <div class="screen with-bar">
      <NavBar title={dayMonth(w.startedAt)} right={<button class="navbtn round tint" onClick={saveTemplate} aria-label="Save as template"><Icon name="trayDown" size={22} /></button>} />
      <div class="list" style="margin-top:12px">
        <button class="row" onClick={rename}>
          <div class="grow">
            <div>{w.name}</div>
            <div class="caption">{longDateTime(w.startedAt)}</div>
          </div>
          <Icon name="edit" size={17} class="sub" />
        </button>
      </div>
      {exercisesOf(w).map(ex => {
        const e = exOf(ex)
        const sets = setsFor(w, ex)
        const tag = tags.get(ex)
        let n = 0
        return (
          <>
            <div class="section-label plain">
              {tag && <div class="hstack caption" style={`color:${tag.color};gap:6px;margin-bottom:4px`}><Icon name="link" size={13} />Superset {tag.letter}</div>}
              <button onClick={() => e && push(() => <ExerciseDetail id={e.id} />)}>{e?.name ?? 'Exercise'}</button>
            </div>
            <div class="list sets" style={tag ? `--ss:${tag.color}` : ''}>
              {sets.map(s => <HistSetRow w={w} set={s} number={s.isWarmup ? 0 : ++n} />)}
              <button class="row add-set" onClick={() => addSet(ex)}><Icon name="plus" size={20} />Add set</button>
            </div>
          </>
        )
      })}
      <div class="list" style="margin-top:20px">
        <button class="row tint" style="font-weight:600;gap:10px" onClick={addExercise}><Icon name="circlePlusFill" size={22} />Add exercise</button>
      </div>
      <div class="section-label">Notes</div>
      <div class="list">
        <textarea class="notes" rows={1} placeholder="Notes" value={w.notes} onInput={e => { const t = e.target as HTMLTextAreaElement; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 160) + 'px'; const v = t.value; update(() => { w.notes = v }) }} />
      </div>
      <div class="list">
        <button class="row red" style="gap:10px" onClick={() => deleteWorkout(w, pop)}><Icon name="trash" size={20} />Delete workout</button>
      </div>
    </div>
  )
}

function HistSetRow({ w, set, number }: { w: Workout; set: WSet; number: number }) {
  const e = exOf(set.ex)
  const cardio = isCardio(e)
  const edit = () => openSetEditor(w, set, number)
  const kind = () => actionSheet({
    title: set.isWarmup ? 'Warm-up set' : `Set ${number}`,
    actions: [
      { label: (set.isWarmup ? '' : '✓ ') + 'Normal set', run: () => update(() => { set.isWarmup = false; updatePR(w, set) }) },
      { label: (set.isWarmup ? '✓ ' : '') + 'Warm-up set', run: () => update(() => { set.isWarmup = true; set.isPR = false }) },
      { label: 'Delete set', danger: true, run: () => update(() => { w.sets = w.sets.filter(s => s !== set); normalizeSupersets(w) }) },
    ],
  })
  const p = cardio ? pace(set.reps, set.distance) : null
  return (
    <div class="set-row">
      <div class="set-main">
        <button class={'set-num' + (set.isWarmup ? ' warm' : '')} onClick={kind}>{set.isWarmup ? 'W' : number}</button>
        {cardio
          ? <button class="set-val" onClick={edit}>{fmt(set.distance)}<small>km</small></button>
          : <button class="set-val" onClick={edit}>{fmt(set.weight)}<small>kg</small></button>}
        <span class="spacer" />
        {cardio
          ? <button class="set-val right" onClick={edit}><span>{duration(set.reps)}</span>{p && <span class="pace">{p}</span>}</button>
          : <button class="set-val" onClick={edit}>{e?.isTimed ? duration(set.reps) : <>{set.reps}<small>reps</small></>}</button>}
        <span class="spacer" />
        {set.isPR && <span class="set-pr"><Icon name="trophy" size={14} fill="currentColor" />PR</span>}
      </div>
    </div>
  )
}

