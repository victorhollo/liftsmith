// Backup files in the same format as the iPhone app, so data moves both ways.
// Dates are seconds since 1 Jan 2001 (Swift's default), photos are base64.
import { S, newId, Exercise, Food, Recipe, putPhoto, getPhoto, ID, Workout } from './model'
import { recomputePRs } from './stats'
import { blobToBase64, base64ToBlob, plural } from './util'

const REF = 978_307_200 // 2001-01-01 in Unix seconds
const toSwift = (ms: number) => ms / 1000 - REF
const fromSwift = (s: number) => Math.round((s + REF) * 1000)

export interface BackupFile {
  version: number; created: number
  exercises: { name: string; muscle: string; isCustom: boolean; isTimed: boolean; restSeconds: number; note: string }[]
  workouts: { name: string; startedAt: number; finishedAt?: number | null; notes: string; sets: { exercise: string; order: number; reps: number; weight: number; isDone: boolean; isPR: boolean; isWarmup: boolean; distance: number; superset?: number | null }[] }[]
  templates: { name: string; items: { exercise: string; order: number; sets: number; reps: number; weight: number; warmups?: string | null; superset?: number | null }[] }[]
  weights: { date: number; kg: number }[]
  photos: { date: number; image: string; thumb: string }[]
  foods?: { name: string; category: string; kcal: number; protein: number; carbs: number; fat: number; portionGrams: number; portionName: string; isLiquid: boolean; units: string; isCustom: boolean; isFavorite: boolean }[]
  foodEntries?: { date: number; meal: number; name: string; amount: number; isRecipe: boolean; kcal: number; protein: number; carbs: number; fat: number; food?: string | null }[]
  recipes?: { name: string; servings: number; steps: string; isFavorite: boolean; ingredients: { order: number; food: string; grams: number }[]; tags?: string | null; minutes?: number | null; isMix?: boolean | null }[]
  plan?: { date: number; meal: number; servings: number; recipe?: string | null; food?: string | null; grams: number; logged: boolean }[]
  measurements?: { date: number; part: string; cm: number }[]
  water?: { date: number; ml: number }[]
}

const exName = (id: ID) => S.exercises.find(e => e.id === id)?.name
const foodName = (id: ID | null) => (id == null ? undefined : S.foods.find(f => f.id === id)?.name)
const recipeName = (id: ID | null) => (id == null ? undefined : S.recipes.find(r => r.id === id)?.name)

export async function snapshot(): Promise<BackupFile> {
  const photos: BackupFile['photos'] = []
  for (const p of S.photos) {
    const data = await getPhoto(p.id)
    if (!data) continue
    photos.push({ date: toSwift(p.date), image: await blobToBase64(data.image), thumb: await blobToBase64(data.thumb) })
  }
  const finished = S.workouts.filter(w => w.finishedAt != null).sort((a, b) => a.startedAt - b.startedAt)
  const file: BackupFile = {
    version: 1,
    created: toSwift(Date.now()),
    exercises: S.exercises.map(e => ({ name: e.name, muscle: e.muscle, isCustom: e.isCustom, isTimed: e.isTimed, restSeconds: e.restSeconds, note: e.note })),
    workouts: finished.map(w => ({
      name: w.name, startedAt: toSwift(w.startedAt), finishedAt: toSwift(w.finishedAt!), notes: w.notes,
      sets: [...w.sets].sort((a, b) => a.order - b.order).flatMap(s => {
        const exercise = exName(s.ex)
        if (!exercise) return []
        const row: BackupFile['workouts'][0]['sets'][0] = { exercise, order: s.order, reps: s.reps, weight: s.weight, isDone: s.isDone, isPR: s.isPR, isWarmup: s.isWarmup, distance: s.distance }
        if (s.superset) row.superset = s.superset
        return [row]
      }),
    })),
    templates: [...S.templates].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map(t => ({
      name: t.name,
      items: [...t.items].sort((a, b) => a.order - b.order).flatMap(i => {
        const exercise = exName(i.ex)
        if (!exercise) return []
        const row: BackupFile['templates'][0]['items'][0] = { exercise, order: i.order, sets: i.sets, reps: i.reps, weight: i.weight }
        if (i.warmups != null) row.warmups = i.warmups
        if (i.superset) row.superset = i.superset
        return [row]
      }),
    })),
    weights: S.weights.map(w => ({ date: toSwift(w.date), kg: w.kg })),
    photos,
    foods: S.foods.filter(f => f.isCustom || f.isFavorite || f.category === 'More foods').map(f => ({
      name: f.name, category: f.category, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, portionGrams: f.portionGrams,
      portionName: f.portionName, isLiquid: f.isLiquid, units: f.units, isCustom: f.isCustom, isFavorite: f.isFavorite,
    })),
    foodEntries: [...S.entries].sort((a, b) => a.date - b.date).map(e => {
      const row: NonNullable<BackupFile['foodEntries']>[0] = { date: toSwift(e.date), meal: e.meal, name: e.name, amount: e.amount, isRecipe: e.isRecipe, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat }
      const f = foodName(e.food)
      if (f) row.food = f
      return row
    }),
    recipes: S.recipes.filter(r => !r.isBuiltIn).map(r => ({
      name: r.name, servings: r.servings, steps: r.steps, isFavorite: r.isFavorite,
      ingredients: r.ingredients.flatMap(i => { const f = foodName(i.food); return f ? [{ order: i.order, food: f, grams: i.grams }] : [] }),
      tags: r.tags, minutes: r.minutes, isMix: r.isMix,
    })),
    plan: [...S.plan].sort((a, b) => a.date - b.date).map(p => {
      const row: NonNullable<BackupFile['plan']>[0] = { date: toSwift(p.date), meal: p.meal, servings: p.servings, grams: p.grams, logged: p.logged }
      const r = recipeName(p.recipe), f = foodName(p.food)
      if (r) row.recipe = r
      if (f) row.food = f
      return row
    }),
    measurements: S.measurements.map(m => ({ date: toSwift(m.date), part: m.part, cm: m.cm })),
    water: [...S.water].sort((a, b) => a.date - b.date).map(w => ({ date: toSwift(w.date), ml: w.ml })),
  }
  return file
}

export interface Report {
  workouts: number; templates: number; weights: number; photos: number; leftOut: number
  foods: number; meals: number; recipes: number; planned: number; measurements: number; water: number
}
export function reportText(r: Report): string {
  const note = r.leftOut === 0 ? '' : ` Left out ${r.leftOut === 1 ? '1 workout' : `${r.leftOut} workouts`} you had deleted.`
  const all = r.workouts + r.templates + r.weights + r.photos + r.foods + r.meals + r.recipes + r.planned + r.measurements + r.water
  if (all === 0) return 'Everything in this backup was already here.' + note
  const parts = [plural(r.workouts, 'workout', 'workouts'), plural(r.templates, 'template', 'templates'),
    plural(r.weights, 'weight entry', 'weight entries'), plural(r.photos, 'photo', 'photos')]
  if (r.foods + r.meals + r.recipes + r.planned + r.measurements + r.water > 0) {
    parts.push(plural(r.meals, 'food entry', 'food entries'), plural(r.foods, 'food', 'foods'), plural(r.recipes, 'recipe', 'recipes'),
      plural(r.planned, 'planned meal', 'planned meals'), plural(r.measurements, 'measurement', 'measurements'), plural(r.water, 'water entry', 'water entries'))
  }
  return 'Added ' + parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] + '.' + note
}

export function parseBackup(text: string): BackupFile {
  const f = JSON.parse(text)
  if (!f || typeof f !== 'object' || !Array.isArray(f.exercises) || !Array.isArray(f.workouts)) throw new Error('not a backup')
  f.templates ??= []; f.weights ??= []; f.photos ??= []
  return f as BackupFile
}

export function baseName(name: string): string {
  const m = name.match(/^(.*) \((\d+)\)$/)
  return m ? m[1] : name
}
function freeName(base: string, taken: Set<string>): string {
  let n = 2
  while (taken.has(`${base} (${n})`)) n++
  return `${base} (${n})`
}

/** Adds what the file has and the app doesn't. Never deletes. */
export async function restore(file: BackupFile): Promise<Report> {
  const report: Report = { workouts: 0, templates: 0, weights: 0, photos: 0, leftOut: 0, foods: 0, meals: 0, recipes: 0, planned: 0, measurements: 0, water: 0 }
  const byName = new Map<string, Exercise>()
  for (const e of S.exercises) if (!byName.has(e.name)) byName.set(e.name, e)
  for (const item of file.exercises) {
    const found = byName.get(item.name)
    if (found) {
      if (!found.note) found.note = item.note ?? ''
      if (found.restSeconds === 0) found.restSeconds = item.restSeconds ?? 0
    } else {
      const e: Exercise = { id: newId(), name: item.name, muscle: item.muscle, isCustom: true, isTimed: !!item.isTimed, restSeconds: item.restSeconds ?? 0, note: item.note ?? '' }
      S.exercises.push(e)
      byName.set(e.name, e)
    }
  }
  const exercise = (name: string): ID => {
    const found = byName.get(name)
    if (found) return found.id
    const e: Exercise = { id: newId(), name, muscle: 'Core', isCustom: true, isTimed: false, restSeconds: 0, note: '' }
    S.exercises.push(e)
    byName.set(name, e)
    return e.id
  }
  const starts = S.workouts.map(w => w.startedAt)
  const deleted = S.settings.deletedStarts
  for (const item of file.workouts) {
    const started = fromSwift(item.startedAt)
    if (starts.some(s => Math.abs(s - started) < 1000)) continue
    if (deleted.some(d => Math.abs(d - started) < 1000)) { report.leftOut++; continue }
    const w: Workout = {
      id: newId(), name: item.name, startedAt: started, finishedAt: item.finishedAt != null ? fromSwift(item.finishedAt) : started,
      notes: item.notes ?? '',
      sets: item.sets.map(s => ({ id: newId(), ex: exercise(s.exercise), order: s.order, reps: s.reps, weight: s.weight, isDone: s.isDone,
        isPR: s.isPR, isWarmup: s.isWarmup, distance: s.distance ?? 0, superset: s.superset ?? 0 })),
    }
    S.workouts.push(w)
    starts.push(started)
    report.workouts++
  }
  const names = new Set(S.templates.map(t => t.name.toLowerCase()))
  let position = Math.max(-1, ...S.templates.map(t => t.position)) + 1
  for (const g of file.templates) {
    if (names.has(g.name.toLowerCase())) continue
    S.templates.push({ id: newId(), name: g.name, position: position++,
      items: g.items.map(r => ({ order: r.order, ex: exercise(r.exercise), sets: r.sets, reps: r.reps, weight: r.weight, warmups: r.warmups ?? null, superset: r.superset ?? 0 })) })
    names.add(g.name.toLowerCase())
    report.templates++
  }
  for (const item of file.weights) {
    const date = fromSwift(item.date)
    if (S.weights.some(w => Math.abs(w.date - date) < 60_000)) continue
    S.weights.push({ id: newId(), date, kg: item.kg })
    report.weights++
  }
  for (const item of file.photos) {
    const date = fromSwift(item.date)
    if (S.photos.some(p => Math.abs(p.date - date) < 1000)) continue
    const id = newId()
    await putPhoto(id, { image: base64ToBlob(item.image), thumb: base64ToBlob(item.thumb) })
    S.photos.push({ id, date })
    report.photos++
  }
  restoreEating(file, report)
  recomputePRs()
  return report
}

function restoreEating(file: BackupFile, report: Report) {
  const foods = new Map<string, Food>()
  const groups = new Map<string, Food[]>()
  for (const f of S.foods) {
    if (!foods.has(f.name)) foods.set(f.name, f)
    const b = baseName(f.name)
    groups.set(b, [...(groups.get(b) ?? []), f])
  }
  const fromFile = new Map<string, Food>()
  const food = (name: string) => fromFile.get(name) ?? foods.get(name)
  const close = (a: number, b: number) => Math.abs(a - b) < 0.05
  for (const item of file.foods ?? []) {
    const base = baseName(item.name)
    const found = groups.get(base)?.find(f => close(f.kcal, item.kcal) && close(f.protein, item.protein) && close(f.carbs, item.carbs) && close(f.fat, item.fat))
    if (found) {
      if (item.isFavorite) found.isFavorite = true
      if (!fromFile.has(item.name)) fromFile.set(item.name, found)
      continue
    }
    const taken = new Set((groups.get(base) ?? []).map(f => f.name))
    const name = taken.has(item.name) ? freeName(base, taken) : item.name
    const made: Food = { id: newId(), name, category: item.category, kcal: item.kcal, protein: item.protein, carbs: item.carbs, fat: item.fat,
      portionGrams: item.portionGrams ?? 100, portionName: item.portionName ?? '', isLiquid: !!item.isLiquid, units: item.units ?? '',
      isCustom: !!item.isCustom, isFavorite: !!item.isFavorite, lastUsed: null }
    S.foods.push(made)
    if (!foods.has(name)) foods.set(name, made)
    groups.set(base, [...(groups.get(base) ?? []), made])
    if (!fromFile.has(item.name)) fromFile.set(item.name, made)
    report.foods++
  }
  const key = (date: number, meal: number, name: string, amount: number, kcal: number) =>
    `${Math.round(date)}|${meal}|${name}|${Math.round(amount * 100)}|${Math.round(kcal * 10)}`
  const have = new Map<string, number>()
  for (const e of S.entries) { const k = key(e.date, e.meal, e.name, e.amount, e.kcal); have.set(k, (have.get(k) ?? 0) + 1) }
  for (const item of file.foodEntries ?? []) {
    const date = fromSwift(item.date)
    const k = key(date, item.meal, item.name, item.amount, item.kcal)
    const n = have.get(k) ?? 0
    if (n > 0) { have.set(k, n - 1); continue }
    S.entries.push({ id: newId(), date, meal: item.meal >= 0 && item.meal <= 3 ? item.meal : 3, name: item.name, amount: item.amount, isRecipe: !!item.isRecipe,
      kcal: item.kcal, protein: item.protein, carbs: item.carbs, fat: item.fat, food: item.food ? food(item.food)?.id ?? null : null })
    report.meals++
  }
  const recipes = new Map<string, Recipe>(), starters = new Map<string, Recipe>(), rgroups = new Map<string, Recipe[]>()
  for (const r of S.recipes) {
    if (r.isBuiltIn) { if (!starters.has(r.name)) starters.set(r.name, r) }
    else {
      if (!recipes.has(r.name)) recipes.set(r.name, r)
      const b = baseName(r.name)
      rgroups.set(b, [...(rgroups.get(b) ?? []), r])
    }
  }
  const rFromFile = new Map<string, Recipe>()
  const recipe = (name: string) => rFromFile.get(name) ?? recipes.get(name) ?? starters.get(name)
  for (const item of file.recipes ?? []) {
    const rows = item.ingredients.flatMap(i => { const f = food(i.food); return f ? [{ f, i }] : [] })
    const grams = rows.reduce((t, r) => t + r.i.grams, 0)
    const base = baseName(item.name)
    const found = rgroups.get(base)?.find(r => r.servings === item.servings && r.ingredients.length === rows.length &&
      Math.abs(r.ingredients.reduce((t, i) => t + i.grams, 0) - grams) < 0.5)
    if (found) { if (!rFromFile.has(item.name)) rFromFile.set(item.name, found); continue }
    const taken = new Set((rgroups.get(base) ?? []).map(r => r.name))
    const name = taken.has(item.name) ? freeName(base, taken) : item.name
    const made: Recipe = { id: newId(), name, servings: item.servings, steps: item.steps ?? '', isBuiltIn: false, isFavorite: !!item.isFavorite,
      tags: item.tags ?? '', minutes: item.minutes ?? 0, isMix: !!item.isMix,
      ingredients: rows.map(r => ({ order: r.i.order, food: r.f.id, grams: r.i.grams })) }
    S.recipes.push(made)
    if (!recipes.has(name)) recipes.set(name, made)
    rgroups.set(base, [...(rgroups.get(base) ?? []), made])
    if (!rFromFile.has(item.name)) rFromFile.set(item.name, made)
    report.recipes++
  }
  const planKey = (date: number, meal: number, name: string) => `${Math.floor(date / 1000)}|${meal}|${name}`
  const havePlan = new Set(S.plan.map(p => {
    const n = S.recipes.find(r => r.id === p.recipe)?.name ?? S.foods.find(f => f.id === p.food)?.name ?? ''
    return planKey(p.date, p.meal, n)
  }))
  for (const item of file.plan ?? []) {
    const planned = item.recipe ? recipe(item.recipe) : undefined
    const eaten = item.food ? food(item.food) : undefined
    const name = planned?.name ?? eaten?.name
    const date = fromSwift(item.date)
    if (!name || havePlan.has(planKey(date, item.meal, name))) continue
    S.plan.push({ id: newId(), date, meal: item.meal, servings: item.servings, recipe: planned?.id ?? null, food: eaten?.id ?? null, grams: item.grams ?? 0, logged: !!item.logged })
    havePlan.add(planKey(date, item.meal, name))
    report.planned++
  }
  for (const item of file.measurements ?? []) {
    const date = fromSwift(item.date)
    if (S.measurements.some(m => Math.abs(m.date - date) < 60_000 && m.part === item.part)) continue
    S.measurements.push({ id: newId(), date, part: item.part, cm: item.cm })
    report.measurements++
  }
  const wkey = (date: number, ml: number) => `${Math.round(date)}|${ml}`
  const haveW = new Map<string, number>()
  for (const w of S.water) { const k = wkey(w.date, w.ml); haveW.set(k, (haveW.get(k) ?? 0) + 1) }
  for (const item of file.water ?? []) {
    const date = fromSwift(item.date)
    const k = wkey(date, item.ml)
    const n = haveW.get(k) ?? 0
    if (n > 0) { haveW.set(k, n - 1); continue }
    S.water.push({ id: newId(), date, ml: item.ml })
    report.water++
  }
}

/** Remember deleted finished workouts, so a restore doesn't bring them back. */
export function forgetWorkouts(ws: Workout[]) {
  const starts = ws.filter(w => w.finishedAt != null).map(w => w.startedAt)
  if (!starts.length) return
  S.settings.deletedStarts = [...S.settings.deletedStarts, ...starts].slice(-2000)
}
