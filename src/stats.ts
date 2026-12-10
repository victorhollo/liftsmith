// Training maths: records, suggestions, warm-ups, levels, streaks, recovery, plateaus, supersets and badges.
import { S, Workout, WSet, Exercise, ID, exOf, counts, isCardio, finishedWorkouts, memo, Template, Weight } from './model'
import { fmt, thousands, weekStart, addDays, DAY, HOUR, now, maxBy, by } from './util'

export const allMuscles = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Core', 'Cardio']
export const recoveryMuscles = allMuscles.filter(m => m !== 'Cardio')

export interface SessionPoint {
  date: number; oneRM: number; weight: number; reps: number; distance: number; volume: number; top: number; sets: string
}

export const durationSteps: number[] = (() => {
  const a: number[] = []
  for (let s = 5; s <= 120; s += 5) a.push(s)
  for (let s = 135; s <= 600; s += 15) a.push(s)
  for (let s = 660; s <= 10800; s += 60) a.push(s)
  return a
})()

export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  const m = Math.floor(seconds / 60), s = seconds % 60
  return s === 0 ? `${m} min` : `${m}:${String(s).padStart(2, '0')} min`
}
export function setText(e: Exercise | undefined, weight: number, reps: number, distance: number): string {
  if (isCardio(e)) return distance > 0 ? `${fmt(distance)} km · ${duration(reps)}` : duration(reps)
  if (e?.isTimed) return `${fmt(weight)} kg · ${duration(reps)}`
  return `${fmt(weight)} kg × ${reps}`
}
export function pace(seconds: number, km: number): string | null {
  if (km <= 0 || seconds <= 0) return null
  const per = Math.round(seconds / km)
  return `${Math.floor(per / 60)}:${String(per % 60).padStart(2, '0')} /km`
}
export const est1RM = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30))
export function maxWeight(reps: number, oneRM: number): number {
  const kg = reps <= 1 ? oneRM : oneRM / (1 + reps / 30)
  return Math.max(0, Math.floor((kg + 0.0001) * 2) / 2)
}
export function maxReps(weight: number, oneRM: number): number {
  if (weight <= 0 || oneRM <= 0 || weight > oneRM + 0.0001) return 0
  return Math.max(1, Math.floor(30 * (oneRM / weight - 1) + 0.0001))
}
export function strength(points: SessionPoint[]) {
  const basis = maxBy(points.slice(-3), p => p.oneRM)
  if (!basis || basis.oneRM <= 0) return null
  return { current: basis.oneRM, best: Math.max(...points.map(p => p.oneRM)), basis }
}
export const durationIndex = (s: number) => {
  let best = 0
  durationSteps.forEach((v, i) => { if (Math.abs(v - s) < Math.abs(durationSteps[best] - s)) best = i })
  return best
}

// MARK: Workout helpers

export const orderedSets = (w: Workout) => [...w.sets].sort((a, b) => a.order - b.order)
export const setsFor = (w: Workout, ex: ID) => orderedSets(w).filter(s => s.ex === ex)
export function exercisesOf(w: Workout): ID[] {
  const seen = new Set<ID>(), out: ID[] = []
  for (const s of orderedSets(w)) if (!seen.has(s.ex)) { seen.add(s.ex); out.push(s.ex) }
  return out
}
export const workoutEnd = (w: Workout) => w.finishedAt ?? now()
export const durationMin = (w: Workout) => (workoutEnd(w) - w.startedAt) / 60000
export const weekDate = (w: Workout) => w.finishedAt ?? w.startedAt
export function totalVolume(w: Workout): number {
  let v = 0
  for (const s of w.sets) if (counts(s) && !exOf(s.ex)?.isTimed) v += s.weight * s.reps
  return v
}
/** Puts a new set right after the exercise's last set (or last). */
export function placeSet(w: Workout, set: WSet, after?: WSet) {
  if (after) {
    for (const s of w.sets) if (s.order > after.order) s.order += 1
    set.order = after.order + 1
  } else {
    set.order = Math.max(-1, ...w.sets.map(s => s.order)) + 1
  }
  w.sets.push(set)
}
export function shortSet(s: WSet): string {
  const e = exOf(s.ex)
  if (isCardio(e) || e?.isTimed) return setText(e, s.weight, s.reps, s.distance)
  return s.weight > 0 ? `${fmt(s.weight)} × ${s.reps}` : `${s.reps} reps`
}

// MARK: Warm-ups

export function warmupPlanOf(sets: WSet[]): string {
  const work = sets.find(s => !s.isWarmup)?.weight ?? 0
  return sets.filter(s => s.isWarmup).map(w => `${work > 0 ? w.weight / work : 0}:${w.reps}`).join(',')
}
export function warmupsFromPlan(plan: string, work: number): { weight: number; reps: number }[] {
  return plan.split(',').flatMap(step => {
    const p = step.split(':')
    if (p.length !== 2) return []
    const share = Number(p[0]), reps = parseInt(p[1])
    if (!isFinite(share) || !isFinite(reps)) return []
    return [{ weight: Math.round(work * share / 2.5) * 2.5, reps }]
  })
}
export function lastWarmupPlan(ex: ID): string {
  const ws = [...finishedWorkouts()].reverse()
  const last = ws.find(w => w.sets.some(s => s.ex === ex && counts(s)))
  return last ? warmupPlanOf(setsFor(last, ex)) : ''
}
export function warmupsFor(weight: number): { weight: number; reps: number }[] {
  const out: { weight: number; reps: number }[] = []
  for (const [share, reps] of [[0.4, 8], [0.6, 5], [0.8, 3]] as const) {
    const kg = Math.round(weight * share / 2.5) * 2.5
    if (kg >= 2.5 && kg < weight && kg !== out[out.length - 1]?.weight) out.push({ weight: kg, reps })
  }
  return out
}

// MARK: History

export function thin<T>(items: T[], limit: number, date: (t: T) => number, score: (t: T) => number): T[] {
  if (items.length <= limit || limit <= 2) return items
  const start = date(items[0]), span = date(items[items.length - 1]) - start
  if (span <= 0) return items
  const step = span / (limit - 2)
  const best = new Map<number, { index: number; score: number }>()
  for (let i = 1; i < items.length - 1; i++) {
    const bucket = Math.floor((date(items[i]) - start) / step), v = score(items[i])
    const kept = best.get(bucket)
    if (kept && kept.score >= v) continue
    best.set(bucket, { index: i, score: v })
  }
  const middle = [...best.values()].map(b => b.index).sort((a, b) => a - b).map(i => items[i])
  return [items[0], ...middle, items[items.length - 1]]
}

export function history(ex: Exercise): SessionPoint[] {
  return memo('hist' + ex.id, () => finishedWorkouts().flatMap(w => {
    const done = setsFor(w, ex.id).filter(counts)
    if (!done.length) return []
    const bodyweight = !ex.isTimed && done.every(s => s.weight === 0)
    const list = bodyweight ? done.map(s => String(s.reps)).join(' · ') + ' reps' : done.map(shortSet).join(' · ')
    if (ex.isTimed) {
      const best = done.reduce((a, b) => (b.distance > a.distance || (b.distance === a.distance && b.reps > a.reps) ? b : a))
      return [{ date: w.startedAt, oneRM: 0, weight: best.weight, reps: best.reps, distance: best.distance, volume: 0, top: 0, sets: list }]
    }
    const best = done.reduce((a, b) => {
      const ea = est1RM(a.weight, a.reps), eb = est1RM(b.weight, b.reps)
      return eb > ea || (eb === ea && b.reps > a.reps) ? b : a
    })
    const volume = done.reduce((t, s) => t + s.weight * s.reps, 0)
    return [{ date: w.startedAt, oneRM: est1RM(best.weight, best.reps), weight: best.weight, reps: best.reps, distance: 0,
      volume, top: Math.max(...done.map(s => s.weight)), sets: list }]
  }))
}

export interface Lift { ex: Exercise; points: SessionPoint[] }
export function lifts(workouts?: Workout[]): Lift[] {
  const make = () => {
    const map = new Map<ID, Lift>()
    const list = (workouts ?? finishedWorkouts()).filter(w => w.finishedAt != null).sort(by(w => w.startedAt))
    for (const w of list) {
      const best = new Map<ID, { weight: number; reps: number; value: number }>()
      for (const s of w.sets) {
        if (!counts(s) || s.weight <= 0) continue
        const e = exOf(s.ex)
        if (!e || e.isTimed) continue
        const value = est1RM(s.weight, s.reps)
        const old = best.get(s.ex)
        if (old && old.value >= value) continue
        best.set(s.ex, { weight: s.weight, reps: s.reps, value })
      }
      for (const [id, item] of best) {
        const e = exOf(id)!
        if (!map.has(id)) map.set(id, { ex: e, points: [] })
        map.get(id)!.points.push({ date: w.startedAt, oneRM: item.value, weight: item.weight, reps: item.reps, distance: 0, volume: 0, top: 0, sets: '' })
      }
    }
    const recent = now() - 12 * 7 * DAY
    return [...map.values()].sort((a, b) => {
      const ra = a.points[a.points.length - 1].date >= recent, rb = b.points[b.points.length - 1].date >= recent
      if (ra !== rb) return ra ? -1 : 1
      if (a.points.length !== b.points.length) return b.points.length - a.points.length
      return a.ex.name.localeCompare(b.ex.name)
    })
  }
  return workouts ? make() : memo('lifts', make)
}

export interface Suggestion { weight: number; reps: number; distance: number; last: string }
export function suggestion(ex: Exercise): Suggestion | null {
  return memo('sugg' + ex.id, () => {
    const ws = [...finishedWorkouts()].reverse()
    const last = ws.find(w => w.sets.some(s => s.ex === ex.id && counts(s)))
    if (!last) return null
    const done = setsFor(last, ex.id).filter(counts)
    if (isCardio(ex)) {
      const top = done.reduce((a, b) => (b.distance > a.distance || (b.distance === a.distance && b.reps > a.reps) ? b : a))
      const text = setText(ex, 0, top.reps, top.distance)
      if (top.distance > 0) return { weight: 0, reps: top.reps, distance: Math.round((top.distance + 0.2) * 10) / 10, last: text }
      return { weight: 0, reps: top.reps + 60, distance: 0, last: text }
    }
    const top = done.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a))
    if (ex.isTimed) {
      const step = top.reps >= 600 ? 60 : top.reps >= 120 ? 15 : 5
      return { weight: top.weight, reps: top.reps + step, distance: 0, last: `${fmt(top.weight)} kg · ${duration(top.reps)}` }
    }
    const text = `${fmt(top.weight)} × ${top.reps}`
    if (top.weight > 0 && top.reps >= 8) return { weight: top.weight + 2.5, reps: 8, distance: 0, last: text }
    return { weight: top.weight, reps: top.reps + 1, distance: 0, last: text }
  })
}

/** The sets done for this exercise last time (for "last 80 × 8" under each row). */
export function lastSets(ex: ID, before?: number): WSet[] {
  const ws = [...finishedWorkouts()].reverse()
  const last = ws.find(w => (before == null || w.startedAt < before) && w.sets.some(s => s.ex === ex && counts(s)))
  return last ? setsFor(last, ex).filter(s => !s.isWarmup) : []
}

// MARK: XP and levels

export function xpFor(w: Workout): number {
  let done = 0, prs = 0
  for (const s of w.sets) { if (s.isDone) done++; if (s.isPR) prs++ }
  return 100 + done * 10 + prs * 50
}
export const totalXP = () => memo('xp', () => finishedWorkouts().reduce((t, w) => t + xpFor(w), 0))
export function level(xp: number) {
  let n = 1
  while (100 * (n + 1) * n <= xp) n++
  const start = 100 * n * (n - 1)
  return { level: n, into: xp - start, need: 100 * (n + 1) * n - start }
}
export function levelTitle(lv: number) {
  const t = ['Rookie', 'Regular', 'Grinder', 'Athlete', 'Beast', 'Machine', 'Legend']
  return t[Math.min(lv - 1, t.length - 1)]
}

// MARK: Records

export function bestBefore(ex: ID, before: number): number {
  let best = 0
  for (const w of finishedWorkouts()) {
    if (w.startedAt >= before) continue
    for (const s of w.sets) if (s.ex === ex && counts(s)) best = Math.max(best, est1RM(s.weight, s.reps))
  }
  return best
}
/** Marks a set as a record when it beats every earlier session and today's other sets. */
export function updatePR(w: Workout, set: WSet) {
  const e = exOf(set.ex)
  const before = bestBefore(set.ex, w.startedAt)
  if (!e || !counts(set) || e.isTimed || set.weight <= 0 || before <= 0) { set.isPR = false; return }
  const today = Math.max(0, ...w.sets.filter(s => s.ex === set.ex && counts(s) && s !== set).map(s => est1RM(s.weight, s.reps)))
  set.isPR = est1RM(set.weight, set.reps) > Math.max(before, today)
}
export function recomputePRs() {
  const best = new Map<ID, number>()
  const list = S.workouts.filter(w => w.finishedAt != null).sort(by(w => w.startedAt))
  for (const w of list) {
    const session = new Map<ID, number>()
    for (const s of orderedSets(w)) {
      const e = exOf(s.ex)
      if (!e || !counts(s) || e.isTimed || s.weight <= 0) { s.isPR = false; continue }
      const v = est1RM(s.weight, s.reps)
      const b = best.get(s.ex)
      s.isPR = b != null ? v > Math.max(b, session.get(s.ex) ?? 0) : false
      session.set(s.ex, Math.max(session.get(s.ex) ?? 0, v))
    }
    for (const [id, v] of session) best.set(id, Math.max(best.get(id) ?? 0, v))
  }
}

// MARK: Weeks

export function weekStreak(): number {
  return memo('streak', () => {
    const weeks = new Set(finishedWorkouts().map(w => weekStart(weekDate(w))))
    let cursor = weekStart(now())
    if (!weeks.has(cursor)) cursor = addDays(cursor, -7)
    let n = 0
    while (weeks.has(cursor)) { n++; cursor = addDays(cursor, -7) }
    return n
  })
}
export interface WeekStats { workouts: number; sets: number; volume: number; minutes: number }
export function weekStats(start: number, upTo?: number): WeekStats {
  const full = addDays(start, 7)
  const end = upTo != null ? Math.min(full, start + upTo) : full
  const out = { workouts: 0, sets: 0, volume: 0, minutes: 0 }
  for (const w of finishedWorkouts()) {
    const d = weekDate(w)
    if (d < start || d >= end) continue
    out.workouts++
    out.sets += w.sets.filter(counts).length
    out.volume += totalVolume(w)
    out.minutes += durationMin(w)
  }
  return out
}
export function muscleSets(days: number): Record<string, number> {
  const since = addDays(now(), -days)
  const out: Record<string, number> = {}
  for (const w of S.workouts) {
    if (w.startedAt < since) continue
    for (const s of w.sets) if (counts(s)) { const m = exOf(s.ex)?.muscle; if (m) out[m] = (out[m] ?? 0) + 1 }
  }
  return out
}

// MARK: Recovery

export interface Recovery { readyAt: number | null; left: number }
export function recoveryWait(r: Recovery): string {
  if (r.readyAt == null) return 'Ready'
  const h = Math.max(1, Math.ceil((r.readyAt - now()) / HOUR))
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h`
}
export function recovery(at = now()): Record<string, Recovery> {
  const latest: Record<string, { ready: number; hours: number }> = {}
  for (const w of S.workouts) {
    const end = w.finishedAt ?? at
    if (end <= at - 72 * HOUR) continue
    const sets: Record<string, number> = {}
    for (const s of w.sets) if (counts(s)) {
      const m = exOf(s.ex)?.muscle
      if (m && m !== 'Cardio') sets[m] = (sets[m] ?? 0) + 1
    }
    for (const [m, c] of Object.entries(sets)) {
      const hours = Math.min(72, Math.max(24, 36 + 3 * c))
      const ready = end + hours * HOUR
      if (ready > (latest[m]?.ready ?? -Infinity)) latest[m] = { ready, hours }
    }
  }
  const out: Record<string, Recovery> = {}
  for (const m of recoveryMuscles) {
    const item = latest[m]
    out[m] = item && item.ready > at
      ? { readyAt: item.ready, left: Math.min(1, (item.ready - at) / (item.hours * HOUR)) }
      : { readyAt: null, left: 0 }
  }
  return out
}
export function templateMuscles(t: Template): string[] {
  return [...new Set(t.items.map(i => exOf(i.ex)?.muscle).filter((m): m is string => !!m && m !== 'Cardio'))]
}
/** A template that only uses rested muscles, the one done longest ago first. */
export function bestTemplate(fresh: Set<string>): Template | undefined {
  const fits = S.templates.filter(t => { const m = templateMuscles(t); return m.length > 0 && m.every(x => fresh.has(x)) })
  if (!fits.length) return undefined
  const last: Record<string, number> = {}
  for (const w of S.workouts) if (fits.some(t => t.name === w.name)) last[w.name] = Math.max(last[w.name] ?? 0, w.startedAt)
  return fits.reduce((a, b) => ((last[b.name] ?? 0) < (last[a.name] ?? 0) ? b : a))
}

// MARK: Plateaus

export interface Plateau { name: string; weeks: number; deload: number; reps: number }
export const plateauTitle = (p: Plateau) => `Plateau: ${p.name} hasn't gone up in ${p.weeks} weeks`
export const plateauAdvice = (p: Plateau) =>
  `Try a lighter week at about ${fmt(p.deload)} kg (10 % less), then build back up. ` +
  `Or change it up: sets of ${p.reps >= 8 ? 5 : 10} instead of ${p.reps}, or a variation.`
export function plateauOf(name: string, points: SessionPoint[], at = now()): Plateau | null {
  const windowStart = at - 28 * DAY, lookback = at - 84 * DAY
  const weighted = points.filter(p => p.oneRM > 0 && p.date >= lookback)
  const recent = weighted.filter(p => p.date >= windowStart)
  if (recent.length < 4) return null
  const older = weighted.filter(p => p.date < windowStart)
  if (!older.length) return null
  let peak = older[0]
  for (const p of older) if (p.oneRM > peak.oneRM) peak = p
  const last = recent[recent.length - 1], first = recent[0]
  const top = Math.max(...recent.map(p => p.oneRM))
  if (top > peak.oneRM + 0.01 || last.oneRM > first.oneRM * 1.02) return null
  const step = last.weight >= 40 ? 2.5 : 1
  const deload = Math.max(step, Math.floor(last.weight * 0.9 / step) * step)
  return { name, weeks: Math.floor((at - peak.date) / (7 * DAY)), deload, reps: last.reps }
}
export function plateaus(): Plateau[] {
  return memo('plateaus', () => {
    const cutoff = now() - 84 * DAY
    return lifts(S.workouts.filter(w => w.startedAt >= cutoff))
      .filter(l => !isCardio(l.ex))
      .flatMap(l => { const p = plateauOf(l.ex.name, l.points); return p ? [p] : [] })
      .sort((a, b) => b.weeks - a.weeks || a.name.localeCompare(b.name))
  })
}
export const isSnoozed = (name: string) => (S.settings.plateauSnooze[name] ?? 0) > now()
export function snoozePlateau(name: string) {
  const t = now()
  const list: Record<string, number> = {}
  for (const [k, v] of Object.entries(S.settings.plateauSnooze)) if (v > t) list[k] = v
  list[name] = t + 14 * DAY
  S.settings.plateauSnooze = list
}
export const plateauFor = (name: string) => plateaus().find(p => p.name === name && !isSnoozed(name))

// MARK: Supersets

export interface Block { ex: ID; sets: WSet[] }
export function blocks(w: Workout): Block[] {
  const index = new Map<ID, number>(), out: Block[] = []
  for (const s of orderedSets(w)) {
    const i = index.get(s.ex)
    if (i != null) out[i].sets.push(s)
    else { index.set(s.ex, out.length); out.push({ ex: s.ex, sets: [s] }) }
  }
  return out
}
const groupOf = (b: Block) => b.sets[0]?.superset ?? 0
function runs(bs: Block[]): [number, number][] {
  const out: [number, number][] = []
  let i = 0
  while (i < bs.length) {
    const g = groupOf(bs[i])
    let j = i + 1
    if (g !== 0) while (j < bs.length && groupOf(bs[j]) === g) j++
    if (j - i >= 2) out.push([i, j])
    i = j
  }
  return out
}
export function supersetRuns(w: Workout): ID[][] {
  const bs = blocks(w)
  return runs(bs).map(([a, b]) => bs.slice(a, b).map(x => x.ex))
}
export function supersetRun(w: Workout, ex: ID): ID[] {
  return supersetRuns(w).find(r => r.includes(ex)) ?? [ex]
}
export const supersetColors = ['#7F4F24', '#296B80', '#853D66']
export function supersetTags(w: Workout, next?: WSet): Map<ID, { letter: string; color: string; isNow: boolean }> {
  const out = new Map<ID, { letter: string; color: string; isNow: boolean }>()
  const bs = blocks(w)
  for (const [a, b] of runs(bs)) {
    for (let k = a; k < b; k++) {
      const g = groupOf(bs[k])
      out.set(bs[k].ex, { letter: String.fromCharCode(65 + k - a), color: supersetColors[Math.abs(g) % 3], isNow: next?.ex === bs[k].ex })
    }
  }
  return out
}
function sequence(w: Workout): { set: WSet; run: number; round: number }[] {
  const bs = blocks(w), rs = runs(bs)
  const out: { set: WSet; run: number; round: number }[] = []
  let i = 0
  while (i < bs.length) {
    const r = rs.findIndex(x => x[0] === i)
    if (r >= 0) {
      const part: { set: WSet; run: number; round: number; member: number }[] = []
      for (let k = rs[r][0]; k < rs[r][1]; k++) {
        const member = k - rs[r][0]
        const warm = bs[k].sets.filter(s => s.isWarmup), work = bs[k].sets.filter(s => !s.isWarmup)
        warm.forEach((s, n) => part.push({ set: s, run: r, round: n - warm.length, member }))
        work.forEach((s, n) => part.push({ set: s, run: r, round: n, member }))
      }
      part.sort((a, b) => a.round - b.round || a.member - b.member)
      out.push(...part.map(p => ({ set: p.set, run: p.run, round: p.round })))
      i = rs[r][1]
    } else {
      out.push(...bs[i].sets.map(s => ({ set: s, run: -1, round: 0 })))
      i++
    }
  }
  return out
}
export function nextSet(w: Workout): WSet | undefined {
  if (!supersetRuns(w).length) return orderedSets(w).find(s => !s.isDone)
  return sequence(w).find(x => !x.set.isDone)?.set
}
/** Rest comes after a superset round, not between its exercises. */
export function restFollows(w: Workout, set: WSet): boolean {
  const seq = sequence(w)
  const i = seq.findIndex(x => x.set === set)
  if (i < 0 || seq[i].run < 0) return true
  return !seq.slice(i + 1).some(x => x.run === seq[i].run && x.round === seq[i].round && !x.set.isDone)
}
export function canSupersetWithNext(w: Workout, ex: ID): boolean {
  const bs = blocks(w)
  const i = bs.findIndex(b => b.ex === ex)
  if (i < 0 || i + 1 >= bs.length) return false
  const g1 = groupOf(bs[i]), g2 = groupOf(bs[i + 1])
  if (g1 !== 0 && g2 !== 0) return false
  const rs = runs(bs)
  const size = (k: number) => { const r = rs.find(x => k >= x[0] && k < x[1]); return r ? r[1] - r[0] : 1 }
  return size(i) + size(i + 1) <= 3
}
export function supersetWithNext(w: Workout, ex: ID) {
  if (!canSupersetWithNext(w, ex)) return
  const bs = blocks(w)
  const i = bs.findIndex(b => b.ex === ex)
  const g1 = groupOf(bs[i]), g2 = groupOf(bs[i + 1])
  const id = g1 || g2 || Math.max(0, ...w.sets.map(s => s.superset)) + 1
  for (const s of [...bs[i].sets, ...bs[i + 1].sets]) s.superset = id
  normalizeSupersets(w)
}
export function leaveSuperset(w: Workout, ex: ID) {
  for (const s of w.sets) if (s.ex === ex) s.superset = 0
  normalizeSupersets(w)
}
export function normalizeSupersets(w: Workout) {
  const bs = blocks(w)
  const seen = new Set<number>()
  let spare = Math.max(0, ...w.sets.map(s => s.superset)) + 1
  let i = 0
  while (i < bs.length) {
    const g = groupOf(bs[i])
    let j = i + 1
    if (g !== 0) while (j < bs.length && j - i < 3 && groupOf(bs[j]) === g) j++
    let assign = 0
    if (g !== 0 && j - i >= 2) {
      if (!seen.has(g)) { seen.add(g); assign = g } else assign = spare++
    }
    for (let k = i; k < j; k++) for (const s of bs[k].sets) s.superset = assign
    i = j
  }
}

// MARK: Badges

export interface Badge {
  id: string; title: string; detail: string; icon: string; goal: number; unit: string; value: number; unlockedAt: number | null
}
interface Totals {
  workouts: number; streak: number; bestStreak: number; prs: number; early: number; late: number
  bestSession: number; lifetime: number; longestMinutes: number; longestCardio: number; benchedBodyweight: number
  heaviest: Record<string, number>; exercises: Set<string>; lastWeek: number | null
}
const rules: [string, string, string, string, number, string, (t: Totals) => number][] = [
  ['first', 'First step', 'Finish your first workout.', 'dumbbell', 1, '', t => t.workouts],
  ['w10', 'Regular', 'Finish 10 workouts.', 'flame', 10, 'workouts', t => t.workouts],
  ['w25', 'Committed', 'Finish 25 workouts.', 'flame', 25, 'workouts', t => t.workouts],
  ['w50', 'Half-century', 'Finish 50 workouts.', 'medal', 50, 'workouts', t => t.workouts],
  ['w100', 'Centurion', 'Finish 100 workouts.', 'crown', 100, 'workouts', t => t.workouts],
  ['s4', 'On a roll', 'Train 4 weeks in a row.', 'calendar', 4, 'weeks', t => t.bestStreak],
  ['s12', 'Habit formed', 'Train 12 weeks in a row.', 'calendar-check', 12, 'weeks', t => t.bestStreak],
  ['s26', 'Unstoppable', 'Train 26 weeks in a row.', 'star', 26, 'weeks', t => t.bestStreak],
  ['pr1', 'Record breaker', 'Set your first personal record.', 'trophy', 1, '', t => t.prs],
  ['pr25', 'Record machine', 'Set 25 personal records.', 'trophy', 25, 'records', t => t.prs],
  ['v5', 'Heavy day', 'Lift 5 000 kg in one workout.', 'weight', 5000, 'kg', t => t.bestSession],
  ['v10', 'Ten tonner', 'Lift 10 000 kg in one workout.', 'weight', 10000, 'kg', t => t.bestSession],
  ['t100', 'Mountain mover', 'Lift 100 000 kg in total.', 'mountain', 100000, 'kg', t => t.lifetime],
  ['bench100', '100 kg bench', 'Bench press 100 kg.', 'dumbbell', 100, 'kg', t => t.heaviest['Bench Press'] ?? 0],
  ['squat140', '140 kg squat', 'Squat 140 kg.', 'activity', 140, 'kg', t => t.heaviest['Squat'] ?? 0],
  ['dead180', '180 kg deadlift', 'Deadlift 180 kg.', 'dumbbell', 180, 'kg', t => t.heaviest['Deadlift'] ?? 0],
  ['bw', 'Own weight', 'Bench press your own body weight (log your weight on Progress).', 'user-check', 1, '', t => t.benchedBodyweight],
  ['early', 'Early bird', 'Start a workout before 7 am.', 'sunrise', 1, '', t => t.early],
  ['late', 'Night owl', 'Start a workout after 9 pm.', 'moon', 1, '', t => t.late],
  ['long', 'Marathon session', 'Train for 90 minutes in one go.', 'timer', 90, 'min', t => t.longestMinutes],
  ['explore', 'Explorer', 'Try 20 different exercises.', 'map', 20, 'exercises', t => t.exercises.size],
  ['run10', 'Long haul', 'Cover 10 km in one cardio set.', 'footprints', 10, 'km', t => t.longestCardio],
]
export function badges(): Badge[] {
  return memo('badges', () => computeBadges(finishedWorkouts(), S.weights))
}
export function computeBadges(workouts: Workout[], weights: Weight[]): Badge[] {
  const byDate = [...weights].sort(by(w => w.date))
  const t: Totals = { workouts: 0, streak: 0, bestStreak: 0, prs: 0, early: 0, late: 0, bestSession: 0, lifetime: 0,
    longestMinutes: 0, longestCardio: 0, benchedBodyweight: 0, heaviest: {}, exercises: new Set(), lastWeek: null }
  const unlocked: Record<string, number> = {}
  for (const w of [...workouts].sort(by(w => w.startedAt))) {
    t.workouts++
    const week = weekStart(weekDate(w))
    if (t.lastWeek != null && week !== t.lastWeek) t.streak = addDays(t.lastWeek, 7) === week ? t.streak + 1 : 1
    else if (t.lastWeek == null) t.streak = 1
    t.lastWeek = week
    t.bestStreak = Math.max(t.bestStreak, t.streak)
    const hour = new Date(w.startedAt).getHours()
    if (hour < 7) t.early++
    if (hour >= 21) t.late++
    t.longestMinutes = Math.max(t.longestMinutes, durationMin(w))
    let bw: number | undefined
    for (const e of byDate) if (e.date <= w.startedAt) bw = e.kg
    bw ??= byDate[0]?.kg
    let volume = 0
    for (const s of w.sets) {
      if (!counts(s)) continue
      const e = exOf(s.ex)
      if (!e?.isTimed) volume += s.weight * s.reps
      if (!e) continue
      if (s.isPR) t.prs++
      t.exercises.add(e.name)
      if (isCardio(e)) t.longestCardio = Math.max(t.longestCardio, s.distance)
      else if (!e.isTimed) {
        t.heaviest[e.name] = Math.max(t.heaviest[e.name] ?? 0, s.weight)
        if (e.name === 'Bench Press' && bw != null && s.weight >= bw) t.benchedBodyweight = 1
      }
    }
    t.bestSession = Math.max(t.bestSession, volume)
    t.lifetime += volume
    for (const r of rules) if (unlocked[r[0]] == null && r[6](t) >= r[4]) unlocked[r[0]] = w.startedAt
  }
  return rules.map(r => ({ id: r[0], title: r[1], detail: r[2], icon: r[3], goal: r[4], unit: r[5], value: r[6](t), unlockedAt: unlocked[r[0]] ?? null }))
}
export const badgeProgress = (b: Badge) => Math.min(1, b.value / b.goal)
export function badgeProgressText(b: Badge): string {
  if (b.goal === 1) return 'Not yet'
  const have = b.value >= 1000 ? Math.floor(b.value).toLocaleString('en-US').replace(/,/g, ' ') : fmt(Math.floor(b.value * 10) / 10)
  return `${have} / ${b.goal.toLocaleString('en-US').replace(/,/g, ' ')} ${b.unit}`
}

// MARK: Bulk coach

export const activityLevels: [string, number][] = [
  ['Mostly sitting, 1-2 workouts', 1.4],
  ['Light job, 3-4 workouts', 1.55],
  ['Active job, 4-5 workouts', 1.7],
  ['Very active / physical job', 1.9],
]
export const gainChoices = [0.15, 0.25, 0.35, 0.5, 0.75]
export interface Targets { kcal: number; protein: number; carbs: number; fat: number }
export function computeTargets(weightKg: number, heightCm: number, age: number, male: boolean, activity: number, gain: number, adjust: number): Targets {
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (male ? 5 : -161)
  const kcal = Math.max(1200, Math.round(bmr * activity + gain * 7700 / 7 + adjust))
  const protein = Math.round(2 * weightKg)
  const fat = Math.round(kcal * 0.25 / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { kcal, protein, carbs, fat }
}
export function latestWeight(): number | undefined {
  return memo('latestWeight', () => [...S.weights].sort(by(w => w.date)).pop()?.kg)
}
export function currentTargets(): Targets {
  const s = S.settings
  return computeTargets(latestWeight() ?? 75, s.bulkHeight, s.bulkAge, s.bulkMale, s.bulkActivity, s.bulkGain, s.bulkAdjust)
}
export function weeklyRate(points: { date: number; kg: number }[], at = now(), days = 21): number | null {
  const from = at - days * DAY
  const recent = points.filter(p => p.date >= from && p.date <= at).sort(by(p => p.date))
  if (recent.length < 3) return null
  const first = recent[0], last = recent[recent.length - 1]
  if (last.date - first.date < 7 * DAY) return null
  const t = recent.map(p => (p.date - first.date) / DAY), y = recent.map(p => p.kg)
  const n = recent.length
  const mt = t.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n
  const den = t.reduce((a, x) => a + (x - mt) ** 2, 0)
  if (den <= 0) return null
  const slope = t.reduce((a, x, i) => a + (x - mt) * (y[i] - my), 0) / den
  return slope * 7
}
export type Verdict = { kind: 'needData' } | { kind: 'slow'; kcal: number } | { kind: 'fast'; kcal: number } | { kind: 'onTrack' }
export function verdict(rate: number | null, goal: number): Verdict {
  if (rate == null) return { kind: 'needData' }
  const kcal = (gap: number) => Math.min(300, Math.max(100, Math.round(gap * 1100 / 50) * 50))
  if (goal - rate > 0.15) return { kind: 'slow', kcal: kcal(goal - rate) }
  if (rate - goal > 0.2) return { kind: 'fast', kcal: kcal(rate - goal) }
  return { kind: 'onTrack' }
}
export function strengthChange(ls: Lift[], at = now()): { percent: number; lifts: number } | null {
  const from = at - 56 * DAY
  const changes: number[] = []
  for (const l of ls) {
    const pts = l.points.filter(p => p.date >= from)
    if (pts.length < 2) continue
    const a = pts[0], b = pts[pts.length - 1]
    if (b.date - a.date < 14 * DAY || a.oneRM <= 0) continue
    changes.push(b.oneRM / a.oneRM - 1)
  }
  if (!changes.length) return null
  return { percent: changes.reduce((x, y) => x + y, 0) / changes.length * 100, lifts: changes.length }
}
export function weightChange(points: { date: number; kg: number }[], at = now()): number | null {
  const recent = points.filter(p => p.date >= at - 56 * DAY).sort(by(p => p.date))
  if (recent.length < 2) return null
  const a = recent[0], b = recent[recent.length - 1]
  if (b.date - a.date < 14 * DAY) return null
  return b.kg - a.kg
}
