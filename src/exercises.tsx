// Exercises tab: the list, adding your own, and one exercise's progress (charts, rep maxes, what-if).
import { useState } from 'preact/hooks'
import { S, Exercise, ID, update, useStore, newId, exOf, isCardio, counts, finishedWorkouts } from './model'
import { allMuscles, history, strength, suggestion, setText, duration, pace, maxWeight, maxReps, thin, setsFor, recomputePRs, SessionPoint } from './stats'
import { fmt, dayMonth, dayMonthYear } from './util'
import { Icon, NavBar, Card, CardTitle, SearchField, Seg, Toggle, openSheet, SheetHead, SheetBody, actionSheet, push, pop } from './ui'
import { LineChart, Legend, Range, ranges, rangeStart, LinePoint } from './chart'
import { searchList } from './search'

export function ExercisesTab() {
  useStore()
  const [q, setQ] = useState('')
  const all = [...S.exercises].sort((a, b) => a.name.localeCompare(b.name))
  const shown = q.trim() ? searchList(all, q, e => e.name) : all
  const muscles = [...allMuscles, ...[...new Set(all.map(e => e.muscle))].filter(m => !allMuscles.includes(m)).sort()]
  return (
    <div class="screen">
      <div class="hstack" style="margin-top:6px">
        <h1 class="bigtitle grow">Exercises</h1>
        <button class="iconbtn filled" onClick={() => openAddExercise('', e => push(() => <ExerciseDetail id={e.id} />))} aria-label="Add exercise"><Icon name="plus" /></button>
      </div>
      <SearchField value={q} onInput={setQ} placeholder="Search" />
      {shown.length === 0 && <div class="empty">No “{q.trim()}”</div>}
      {q.trim()
        ? shown.length > 0 && <div class="list" style="margin-top:12px">{shown.map(e => <ExRow e={e} />)}</div>
        : muscles.map(m => {
          const items = shown.filter(e => e.muscle === m)
          return items.length ? <><div class="section-label">{m}</div><div class="list">{items.map(e => <ExRow e={e} />)}</div></> : null
        })}
    </div>
  )
}
function ExRow({ e }: { e: Exercise }) {
  return (
    <button class="row" onClick={() => push(() => <ExerciseDetail id={e.id} />)}>
      <span class="grow">{e.name}</span>
      {e.isCustom && <span class="caption">Yours</span>}
      <Icon name="chevronRight" size={18} class="chev" />
    </button>
  )
}

// MARK: New exercise

export function openAddExercise(initialName: string, onCreate?: (e: Exercise) => void) {
  openSheet(close => <AddExercise initial={initialName} close={close} onCreate={onCreate} />, { full: true })
}
function AddExercise({ initial, close, onCreate }: { initial: string; close: () => void; onCreate?: (e: Exercise) => void }) {
  const [name, setName] = useState(initial)
  const [muscle, setMuscle] = useState('Chest')
  const [timed, setTimed] = useState(false)
  const trimmed = name.trim()
  const duplicate = S.exercises.some(e => e.name.toLowerCase() === trimmed.toLowerCase())
  const ok = trimmed.length > 0 && !duplicate
  const add = () => {
    if (!ok) return
    const e: Exercise = { id: newId(), name: trimmed, muscle, isCustom: true, isTimed: timed || muscle === 'Cardio', restSeconds: 0, note: '' }
    update(s => { s.exercises.push(e) })
    close()
    onCreate?.(e)
  }
  return (
    <>
      <SheetHead title="New exercise" left={<button class="navbtn" onClick={close}>Cancel</button>}
        right={<button class="navbtn strong" disabled={!ok} style={ok ? '' : 'opacity:.4'} onClick={add}>Add</button>} />
      <SheetBody>
        <input class="field" placeholder="Name" value={name} autoFocus onInput={e => setName((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        {duplicate && <p class="gold caption hstack" style="margin-top:8px;color:var(--gold)"><Icon name="alert" size={14} />You already have an exercise with this name.</p>}
        <div class="section-label">Muscle group</div>
        <div class="chips wrap">{allMuscles.map(m => <button class={'pill' + (m === muscle ? ' on' : ' plain')} onClick={() => setMuscle(m)}>{m}</button>)}</div>
        <div class="list" style="margin-top:18px">
          <div class="row" style={muscle === 'Cardio' ? 'opacity:.45' : ''}>
            <div class="grow"><div>Timed exercise</div><div class="caption">Log time instead of reps (plank, carries…)</div></div>
            <Toggle on={timed || muscle === 'Cardio'} onChange={v => muscle !== 'Cardio' && setTimed(v)} />
          </div>
        </div>
        {muscle === 'Cardio' && <p class="caption" style="margin:0 4px">Cardio is always logged as time and distance.</p>}
        <button class="btn" style="margin-top:18px" disabled={!ok} onClick={add}>Add exercise</button>
      </SheetBody>
    </>
  )
}

/** Removes a custom exercise with all its sets and template rows, then re-marks PRs. */
function deleteExercise(id: ID) {
  update(s => {
    for (const w of s.workouts) w.sets = w.sets.filter(x => x.ex !== id)
    s.workouts = s.workouts.filter(w => w.finishedAt == null || w.sets.length > 0)
    for (const t of s.templates) t.items = t.items.filter(i => i.ex !== id)
    s.exercises = s.exercises.filter(e => e.id !== id)
    recomputePRs()
  })
}

// MARK: Exercise detail

export function ExerciseDetail({ id }: { id: ID }) {
  useStore()
  const e = exOf(id)
  if (!e) return <div class="screen with-bar"><NavBar title="Exercise" /><div class="empty">This exercise was deleted.</div></div>
  const points = history(e)
  const del = () => actionSheet({
    title: `Delete ${e.name}?`, message: 'Its sets are removed from your history and templates too.',
    actions: [{ label: 'Delete exercise', danger: true, run: () => { pop(); setTimeout(() => deleteExercise(e.id), 50) } }],
  })
  return (
    <div class="screen with-bar">
      <NavBar title={e.name} right={e.isCustom ? <button class="iconbtn" onClick={del} aria-label="Delete exercise"><Icon name="trash" /></button> : undefined} />
      {e.note && <div class="hint-box hstack"><Icon name="note" size={16} />{e.note}</div>}
      {points.length === 0
        ? <Card><p class="sub">No history yet. Log this exercise in a workout and your progress shows up here.</p></Card>
        : isCardio(e) ? <Cardio points={points} />
          : e.isTimed ? <Timed points={points} />
            : points.every(p => p.weight === 0) ? <Bodyweight points={points} />
              : <Strength e={e} points={points} />}
      {points.length > 0 && <RecentSessions points={points} />}
    </div>
  )
}

function Stats3({ items }: { items: [string, string][] }) {
  return <div class="stat-grid mb">{items.map(([v, l]) => <div class="stat"><div class="v ellipsis">{v}</div><div class="l">{l}</div></div>)}</div>
}

function Strength({ e, points }: { e: Exercise; points: SessionPoint[] }) {
  const today = strength(points)
  const best = points.reduce((a, b) => (b.oneRM > a.oneRM ? b : a))
  const first = points[0].oneRM, last = points[points.length - 1].oneRM
  const next = suggestion(e)
  const sets = finishedWorkouts().flatMap(w => setsFor(w, e.id).filter(s => counts(s) && s.weight > 0))
  const bests: Record<number, number> = {}
  for (const s of sets) for (let r = 1; r <= Math.min(s.reps, 12); r++) if (s.weight > (bests[r] ?? 0)) bests[r] = s.weight
  const pct = points.length >= 2 && first > 0 ? Math.round(((last - first) / first) * 100) : null
  return (
    <>
      <Stats3 items={[[`${Math.floor(today?.current ?? best.oneRM)} kg`, 'Est. max'], [`${fmt(best.weight)} × ${best.reps}`, 'Best set'], [String(points.length), 'Sessions']]} />
      {pct != null && (
        <Card><div class="hstack small" style={`color:${pct >= 0 ? 'var(--mint)' : 'var(--gold)'}`}><Icon name={pct >= 0 ? 'trend' : 'trendDown'} size={16} />{pct >= 0 ? '+' : ''}{pct}% stronger since your first session</div></Card>
      )}
      {next && (
        <Card>
          <div class="hstack" style="align-items:flex-start">
            <Icon name="sparkles" size={18} class="olive" />
            <div><div class="small">Next time: {setText(e, next.weight, next.reps, next.distance)}</div><div class="caption">Last time your best set was {next.last}</div></div>
          </div>
        </Card>
      )}
      <StrengthChart points={points} />
      {today && <RepMaxCard s={today} bests={bests} />}
      {today && <WhatIf s={today} records={sets.map(x => [x.weight, x.reps] as [number, number])} />}
    </>
  )
}

function StrengthChart({ points }: { points: SessionPoint[] }) {
  const [heaviest, setHeaviest] = useState(false)
  const [range, setRange] = useState<Range>('All')
  const [picked, setPicked] = useState<LinePoint | null>(null)
  const value = (p: SessionPoint) => (heaviest ? p.top : p.oneRM)
  const shown = thin(points.filter(p => p.date >= rangeStart(range)), 80, p => p.date, value)
  const lo = Math.min(...shown.map(value)), hi = Math.max(...shown.map(value))
  const sel = picked ? shown.find(p => p.date === picked.x) : undefined
  return (
    <Card>
      <CardTitle>Strength over time</CardTitle>
      <Seg options={['max', 'top'] as const} value={heaviest ? 'top' : 'max'} onChange={v => setHeaviest(v === 'top')} labels={v => (v === 'max' ? 'Estimated max' : 'Heaviest set')} />
      <p class="caption ellipsis" style={`margin:10px 0 6px;${sel ? 'color:var(--olive)' : ''}`}>
        {sel ? `${dayMonthYear(sel.date)} · ${fmt(value(sel))} kg · best set ${fmt(sel.weight)} × ${sel.reps}`
          : heaviest ? 'Heaviest weight you lifted each session' : 'Estimated 1-rep max from your best set each session'}
      </p>
      {shown.length < 2
        ? <div class="sub small center" style="padding:70px 0">Not enough sessions in this time span yet.</div>
        : <LineChart series={[{ points: shown.map(p => ({ x: p.date, y: value(p) })) }]} height={190}
          floor={Math.max(0, lo - Math.max((hi - lo) * 0.15, 2))} ceiling={hi + Math.max((hi - lo) * 0.12, 2)} picked={picked} onPick={setPicked} />}
      <div style="margin-top:10px"><Seg options={ranges} value={range} onChange={setRange} /></div>
    </Card>
  )
}

function RepMaxCard({ s, bests }: { s: NonNullable<ReturnType<typeof strength>>; bests: Record<number, number> }) {
  const reps = Array.from({ length: 12 }, (_, i) => i + 1)
  return (
    <Card>
      <CardTitle icon="bars" right={<span class="caption">kg</span>}>Rep max estimates</CardTitle>
      <LineChart xDates={false} xMin={1} xMax={12} xTicks={[1, 3, 5, 8, 10, 12]} height={150}
        series={[{ points: reps.map(r => ({ x: r, y: maxWeight(r, s.current) })), dots: false, area: false }]}
        marks={Object.entries(bests).map(([r, w]) => ({ x: Number(r), y: w, color: 'var(--gold)' }))} />
      <Legend items={[{ color: 'var(--olive)', label: 'Estimate' }, { color: 'var(--gold)', label: 'Your best', dot: true }]} />
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0">
        {reps.map(r => {
          const est = maxWeight(r, s.current), best = bests[r]
          const chance = best != null && est >= best + 2.5
          return (
            <div style={`padding:10px;border-radius:12px;background:${chance ? 'rgba(127,79,36,0.12)' : 'rgba(0,0,0,0.04)'};${chance ? 'box-shadow:inset 0 0 0 1px rgba(127,79,36,0.5)' : ''}`}>
              <div class="caption">{r} rep{r === 1 ? '' : 's'}</div>
              <b class="num">{fmt(est)} kg</b>
              <div class="caption" style={chance ? 'color:var(--gold);font-weight:700' : ''}>{best == null ? 'not tried' : chance ? `beat ${fmt(best)}` : `best ${fmt(best)}`}</div>
            </div>
          )
        })}
      </div>
      <p class="caption">Based on {fmt(s.basis.weight)} kg × {s.basis.reps} on {dayMonth(s.basis.date)}, your best set lately. Gold tiles: you can likely beat your record for that many reps.</p>
    </Card>
  )
}

function WhatIf({ s, records }: { s: NonNullable<ReturnType<typeof strength>>; records: [number, number][] }) {
  const [weight, setWeight] = useState(s.basis.weight + 2.5)
  const reps = maxReps(weight, s.current)
  const done = records.filter(r => r[0] >= weight).map(r => r[1])
  const most = done.length ? Math.max(...done) : null
  const note = reps === 0 ? `That's above your estimated max of ${fmt(maxWeight(1, s.current))} kg.`
    : most == null ? "You haven't lifted this much yet. It would be a new best weight."
      : reps > most ? `Your most at ${fmt(weight)} kg or more is ${most} reps, so this could be a record.`
        : `Your most at ${fmt(weight)} kg or more is ${most} reps.`
  const step = (d: number) => setWeight(w => Math.min(500, Math.max(2.5, w + d)))
  return (
    <Card>
      <CardTitle icon="wand">What if I add weight?</CardTitle>
      <div class="hstack" style="gap:12px">
        <button class="iconbtn filled" style="width:40px;height:40px" onClick={() => step(-2.5)}><Icon name="minus" /></button>
        <div class="center" style="min-width:96px"><b class="num" style="font-size:22px">{fmt(weight)} kg</b><div class="caption">weight</div></div>
        <button class="iconbtn filled" style="width:40px;height:40px" onClick={() => step(2.5)}><Icon name="plus" /></button>
        <div class="grow" />
        <div style="text-align:right"><b class="num olive" style="font-size:24px">{reps === 0 ? '–' : reps > 30 ? '30+' : `≈ ${reps}`}</b><div class="caption">{reps === 1 ? 'rep' : 'reps'}</div></div>
      </div>
      <p class="caption" style="margin-top:12px">{note}</p>
    </Card>
  )
}

function Trend({ title, points, unit, lowerIsBetter }: { title: string; points: [number, number][]; unit: string; lowerIsBetter?: boolean }) {
  const [picked, setPicked] = useState<LinePoint | null>(null)
  const values = thin(points, 80, p => p[0], p => (lowerIsBetter ? -p[1] : p[1]))
  const lo = Math.min(...values.map(v => v[1])), hi = Math.max(...values.map(v => v[1]))
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {picked && <p class="caption olive" style="margin:-4px 0 6px">{dayMonthYear(picked.x)} · {fmt(Math.round(picked.y * 10) / 10)} {unit}</p>}
      <LineChart series={[{ points: values.map(([x, y]) => ({ x, y })) }]} height={180}
        floor={Math.max(0, lo - Math.max((hi - lo) * 0.15, 0.5))} ceiling={hi + Math.max((hi - lo) * 0.1, 0.5)} picked={picked} onPick={setPicked} />
    </Card>
  )
}

function Bodyweight({ points }: { points: SessionPoint[] }) {
  return (
    <>
      <Stats3 items={[[String(Math.max(...points.map(p => p.reps))), 'Most reps'], [String(points[points.length - 1].reps), 'Last time'], [String(points.length), 'Sessions']]} />
      <Trend title="Most reps in a set" points={points.map(p => [p.date, p.reps])} unit="reps" />
    </>
  )
}
function Timed({ points }: { points: SessionPoint[] }) {
  const best = points.reduce((a, b) => (b.reps > a.reps ? b : a))
  return (
    <>
      <Stats3 items={[[duration(best.reps), 'Longest'], [duration(points[points.length - 1].reps), 'Last time'], [String(points.length), 'Sessions']]} />
      <Trend title="Longest set over time" points={points.map(p => [p.date, p.reps / 60])} unit="min" />
    </>
  )
}
function Cardio({ points }: { points: SessionPoint[] }) {
  const far = points.reduce((a, b) => (b.distance > a.distance ? b : a))
  const paces = points.filter(p => p.distance > 0).map(p => ({ p, perKm: p.reps / p.distance }))
  const fastest = paces.length ? paces.reduce((a, b) => (b.perKm < a.perKm ? b : a)) : undefined
  return (
    <>
      <Stats3 items={[[far.distance > 0 ? `${fmt(far.distance)} km` : duration(far.reps), 'Best'], [fastest ? pace(fastest.p.reps, fastest.p.distance) ?? '–' : '–', 'Fastest pace'], [String(points.length), 'Sessions']]} />
      {points.some(p => p.distance > 0) && <Trend title="Distance" points={points.map(p => [p.date, p.distance])} unit="km" />}
      {paces.length >= 2 && <Trend title="Pace (min per km, lower is faster)" points={paces.map(x => [x.p.date, x.perKm / 60])} unit="min/km" lowerIsBetter />}
      <Trend title="Time" points={points.map(p => [p.date, p.reps / 60])} unit="min" />
    </>
  )
}
function RecentSessions({ points }: { points: SessionPoint[] }) {
  return (
    <Card>
      <CardTitle>Recent sessions</CardTitle>
      {points.slice(-5).reverse().map(p => (
        <div class="hstack small" style="align-items:baseline;gap:12px;margin-top:8px">
          <span style="width:64px;flex-shrink:0">{dayMonth(p.date)}</span>
          <span class="sub grow">{p.sets}</span>
        </div>
      ))}
    </Card>
  )
}
