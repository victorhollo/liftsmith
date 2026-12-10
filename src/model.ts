// Everything the app stores, kept in one object in memory and saved to IndexedDB on this device.
import { useEffect, useState } from 'preact/hooks'

export type ID = number

export interface Exercise {
  id: ID; name: string; muscle: string; isCustom: boolean; isTimed: boolean
  /** 0 = use the default from Settings. */
  restSeconds: number
  note: string
}
export interface WSet {
  id: ID; ex: ID; order: number
  /** Seconds for timed exercises and cardio. */
  reps: number
  weight: number; isDone: boolean; isPR: boolean; isWarmup: boolean
  /** Kilometres, for cardio. */
  distance: number
  /** 0 = not in a superset. */
  superset: number
}
export interface Workout {
  id: ID; name: string; startedAt: number; finishedAt: number | null; notes: string; sets: WSet[]
}
export interface Weight { id: ID; date: number; kg: number }
export interface Photo { id: ID; date: number }
export interface TItem {
  order: number; ex: ID; sets: number; reps: number; weight: number
  /** "share:reps,…"; "" none; null = never saved. */
  warmups: string | null
  superset: number
}
export interface Template { id: ID; name: string; position: number; items: TItem[] }
export interface Food {
  id: ID; name: string; category: string
  kcal: number; protein: number; carbs: number; fat: number
  portionGrams: number; portionName: string; isLiquid: boolean; units: string
  isCustom: boolean; isFavorite: boolean; lastUsed: number | null
  /** A bundled library food (not one you made or copied in). */
  builtIn?: boolean
}
export interface FoodEntry {
  id: ID; date: number; meal: number; name: string
  /** Grams for a food, servings for a recipe. */
  amount: number
  isRecipe: boolean
  kcal: number; protein: number; carbs: number; fat: number
  food: ID | null
}
export interface Ingredient { order: number; food: ID | null; grams: number }
export interface Recipe {
  id: ID; name: string; servings: number; steps: string; isBuiltIn: boolean; isFavorite: boolean
  tags: string; minutes: number; isMix: boolean; ingredients: Ingredient[]
}
export interface PlanEntry {
  id: ID; date: number; meal: number; servings: number; recipe: ID | null; food: ID | null; grams: number; logged: boolean
}
export interface Measurement { id: ID; date: number; part: string; cm: number }
export interface Water { id: ID; date: number; ml: number }

export interface Settings {
  restSeconds: number
  weeklyGoal: number
  groqKey: string
  strengthLifts: string[] | null
  plateauSnooze: Record<string, number>
  lastBackup: number
  deletedStarts: number[]
  waterGoal: number
  bulkActivity: number; bulkAdjust: number; bulkAdjustDate: number; bulkAge: number
  bulkGain: number; bulkHeight: number; bulkMale: boolean
  shopChecked: string[]
  seenBadges: string[]
  installHintHidden: boolean
}

export interface State {
  v: 1
  nextId: number
  exercises: Exercise[]
  workouts: Workout[]
  weights: Weight[]
  photos: Photo[]
  templates: Template[]
  foods: Food[]
  entries: FoodEntry[]
  recipes: Recipe[]
  plan: PlanEntry[]
  measurements: Measurement[]
  water: Water[]
  settings: Settings
  seeded: { exercises: number; foods: number; recipes: number }
}

export const defaultSettings = (): Settings => ({
  restSeconds: 90, weeklyGoal: 3, groqKey: '', strengthLifts: null, plateauSnooze: {}, lastBackup: 0,
  deletedStarts: [], waterGoal: 2500,
  bulkActivity: 1.55, bulkAdjust: 0, bulkAdjustDate: 0, bulkAge: 25, bulkGain: 0.35, bulkHeight: 178, bulkMale: true,
  shopChecked: [], seenBadges: [], installHintHidden: false,
})

const empty = (): State => ({
  v: 1, nextId: 1, exercises: [], workouts: [], weights: [], photos: [], templates: [], foods: [], entries: [],
  recipes: [], plan: [], measurements: [], water: [], settings: defaultSettings(),
  seeded: { exercises: 0, foods: 0, recipes: 0 },
})

/** The live data. Change it only inside `update`. */
export let S: State = empty()
let version = 0
const listeners = new Set<() => void>()

export function newId(): ID { return S.nextId++ }

/** Changes the data, redraws and saves soon after. */
export function update(fn: (s: State) => void) {
  fn(S)
  touch()
}
export function touch() {
  version++
  cache.clear()
  listeners.forEach(l => l())
  scheduleSave()
}

/** Redraws the component whenever the data changes. */
export function useStore(): number {
  const [, set] = useState(0)
  useEffect(() => {
    const l = () => set(v => v + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  return version
}

/** Remembers a derived value until the data changes. */
const cache = new Map<string, unknown>()
export function memo<T>(key: string, make: () => T): T {
  if (cache.has(key)) return cache.get(key) as T
  const v = make()
  cache.set(key, v)
  return v
}

export const exMap = () => memo('exMap', () => new Map(S.exercises.map(e => [e.id, e])))
export const exOf = (id: ID) => exMap().get(id)
export const foodMap = () => memo('foodMap', () => new Map(S.foods.map(f => [f.id, f])))
export const foodOf = (id: ID | null) => (id == null ? undefined : foodMap().get(id))
export const recipeMap = () => memo('recipeMap', () => new Map(S.recipes.map(r => [r.id, r])))
export const recipeOf = (id: ID | null) => (id == null ? undefined : recipeMap().get(id))
export const isCardio = (e?: Exercise) => e?.muscle === 'Cardio'
export const counts = (s: WSet) => s.isDone && !s.isWarmup
export const finishedWorkouts = () =>
  memo('finished', () => S.workouts.filter(w => w.finishedAt != null).sort((a, b) => a.startedAt - b.startedAt))
export const activeWorkout = () => S.workouts.find(w => w.finishedAt == null)

// MARK: IndexedDB

let dbp: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('liftsmith', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv')
      r.result.createObjectStore('photos')
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}
function req<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then(d => new Promise<T>((res, rej) => {
    const tx = d.transaction(store, mode)
    const r = fn(tx.objectStore(store))
    tx.oncomplete = () => res(r.result as T)
    tx.onerror = () => rej(tx.error)
    tx.onabort = () => rej(tx.error)
  }))
}

export interface PhotoData { image: Blob; thumb: Blob }
export const putPhoto = (id: ID, data: PhotoData) => req<void>('photos', 'readwrite', s => s.put(data, id))
export const getPhoto = (id: ID) => req<PhotoData | undefined>('photos', 'readonly', s => s.get(id))
export const deletePhoto = (id: ID) => req<void>('photos', 'readwrite', s => s.delete(id))

let saveTimer: number | undefined
let saving: Promise<void> = Promise.resolve()
export let saveError = ''
function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(saveNow, 400)
}
export function saveNow(): Promise<void> {
  clearTimeout(saveTimer)
  const snapshot = JSON.parse(JSON.stringify(S))
  saving = saving.then(() => req<void>('kv', 'readwrite', s => s.put(snapshot, 'state')))
    .then(() => { saveError = '' })
    .catch(e => { saveError = String(e); console.error('save failed', e) })
  return saving
}
// Save right away when the app goes to the background.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow() })
  window.addEventListener('pagehide', () => { saveNow() })
}

export async function load(): Promise<void> {
  const stored = await req<State | undefined>('kv', 'readonly', s => s.get('state'))
  const base = empty()
  if (stored) {
    S = { ...base, ...stored, settings: { ...base.settings, ...stored.settings }, seeded: { ...base.seeded, ...stored.seeded } }
  } else {
    S = base
  }
  try { await navigator.storage?.persist?.() } catch { /* not offered */ }
}
