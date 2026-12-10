// Food maths: macros, units ("2 cookies (30 g)"), recipes, meals.
import { Food, FoodEntry, Recipe, PlanEntry, S, foodOf, recipeOf, memo } from './model'
import { trim, rawTrim, startOfDay, addDays } from './util'

export interface Macros { kcal: number; protein: number; carbs: number; fat: number }
export const zero = (): Macros => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 })
export const add = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat })
export const scale = (m: Macros, k: number): Macros => ({ kcal: m.kcal * k, protein: m.protein * k, carbs: m.carbs * k, fat: m.fat * k })
export const total = (xs: Macros[]) => xs.reduce(add, zero())
export const foodMacros = (f: Food, grams: number): Macros => scale({ kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat }, grams / 100)

export const LIMIT_AMOUNT = 99_999
export const LIMIT_NUTRIENT = 9_999

export const meals = [
  { id: 0, title: 'Breakfast', icon: 'sunrise' },
  { id: 1, title: 'Lunch', icon: 'sun' },
  { id: 2, title: 'Dinner', icon: 'moon' },
  { id: 3, title: 'Snacks', icon: 'carrot' },
]
export const mealTitle = (m: number) => meals[m]?.title ?? 'Snacks'
/** The meal that fits the time of day. */
export function mealNow(t = Date.now()): number {
  const h = new Date(t).getHours()
  return h < 10 ? 0 : h < 15 ? 1 : h < 20 ? 2 : 3
}

export const foodGroups = ['Meat', 'Fish', 'Eggs & dairy', 'Grains & bread', 'Potatoes & legumes', 'Fruit', 'Vegetables',
  'Nuts & fats', 'Sweets & snacks', 'Drinks', 'Supplements', 'Sauces', 'More foods', 'My foods']
export const FINELI_CATEGORY = 'More foods'
export const FINELI_CREDIT = 'Food data: Fineli, Finnish Institute for Health and Welfare (THL), CC BY 4.0.'

// MARK: Units

export interface Unit { name: string; grams: number }
export function parseUnits(text: string): Unit[] {
  return text.split(';').flatMap(part => {
    const i = part.indexOf('=')
    if (i < 0) return []
    const g = Number(part.slice(i + 1))
    if (!isFinite(g) || g <= 0) return []
    return [{ name: part.slice(0, i).trim(), grams: g }]
  })
}
export const formatUnits = (u: Unit[]) => u.map(x => `${x.name}=${rawTrim(x.grams, 4)}`).join(';')
const abbreviations = new Set(['tbsp', 'tsp', 'dl', 'cl', 'ml', 'g', 'kg'])
export function pluralUnit(name: string, count: number): string {
  const n = name.toLowerCase()
  if (Math.abs(count - 1) < 0.001 || abbreviations.has(n) || (n.endsWith('s') && !n.endsWith('ss'))) return name
  if (n.endsWith('s') || n.endsWith('x') || n.endsWith('ch') || n.endsWith('sh')) return name + 'es'
  if (n.endsWith('y') && n.length > 1 && !'aeiou'.includes(n[n.length - 2])) return name.slice(0, -1) + 'ies'
  return name + 's'
}
export function looksLiquid(name: string, category: string): boolean {
  const n = name.toLowerCase()
  if (category === 'Drinks') return true
  if (n.includes('powder') || n.includes('chocolate bar') || n.includes('cheese')) return false
  return n.startsWith('milk,') || n === 'milk' || n.includes('juice') || n.includes('smoothie') || n.includes('shake (ready)')
}
export function extraUnits(name: string): Unit[] {
  const n = name.toLowerCase()
  if (n.includes('oil') && !n.includes('tuna') && !n.includes('sardine')) return [{ name: 'tsp', grams: 4.5 }]
  if (n.includes('peanut butter') || n.includes('almond butter')) return [{ name: 'tsp', grams: 5 }]
  if (n.includes('mayonnaise') || n.includes('ketchup')) return [{ name: 'tsp', grams: 5 }]
  return []
}
export const unitLabel = (f: Food) => (f.isLiquid ? 'ml' : 'g')
export function namedUnits(f: Food): Unit[] {
  const out: Unit[] = []
  if (f.portionName && f.portionGrams > 0) out.push({ name: f.portionName, grams: f.portionGrams })
  for (const u of parseUnits(f.units)) {
    if (out.some(o => o.name.toLowerCase() === u.name.toLowerCase())) continue
    if (f.isLiquid && u.name.toLowerCase() === 'dl') continue
    out.push(u)
  }
  return out
}
/** "30 g", or "2 cookies (30 g)" when the amount is a whole or half number of one of its units. */
export function describe(f: Food, grams: number): string {
  const plain = `${trim(grams)} ${unitLabel(f)}`
  for (const u of namedUnits(f)) {
    const n = grams / u.grams
    if (n >= 0.5 && n <= 24 && Math.abs(n * 2 - Math.round(n * 2)) < 0.03) return `${trim(n)} ${pluralUnit(u.name, n)} (${plain})`
  }
  return plain
}

// MARK: Recipes

export function recipeTotal(r: Recipe): Macros {
  return total(r.ingredients.map(i => { const f = foodOf(i.food); return f ? foodMacros(f, i.grams) : zero() }))
}
export const perServing = (r: Recipe) => scale(recipeTotal(r), 1 / Math.max(r.servings, 1))
export const NOTE_MARKER = 'AI idea'
const stepLines = (r: Recipe) => r.steps.split('\n').map(s => s.trim()).filter(Boolean)
export const methodSteps = (r: Recipe) => stepLines(r).filter(s => !s.startsWith(NOTE_MARKER))
export const recipeNote = (r: Recipe) => stepLines(r).find(s => s.startsWith(NOTE_MARKER))
export const recipeGrams = (r: Recipe) => r.ingredients.reduce((t, i) => t + i.grams, 0)

export const entryMacros = (e: FoodEntry): Macros => ({ kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat })
export function planMacros(p: PlanEntry): Macros {
  const r = recipeOf(p.recipe)
  if (r) return scale(perServing(r), p.servings)
  const f = foodOf(p.food)
  return f ? foodMacros(f, p.grams) : zero()
}
export const planName = (p: PlanEntry) => recipeOf(p.recipe)?.name ?? foodOf(p.food)?.name ?? 'Deleted item'

export function entriesOn(day: number): FoodEntry[] {
  const a = startOfDay(day), b = addDays(a, 1)
  return memo('entries' + a, () => S.entries.filter(e => e.date >= a && e.date < b).sort((x, y) => x.date - y.date))
}
export function waterOn(day: number): number {
  const a = startOfDay(day), b = addDays(a, 1)
  return S.water.filter(w => w.date >= a && w.date < b).reduce((t, w) => t + w.ml, 0)
}
export function planOn(day: number): PlanEntry[] {
  const a = startOfDay(day), b = addDays(a, 1)
  return S.plan.filter(p => p.date >= a && p.date < b).sort((x, y) => x.meal - y.meal || x.date - y.date)
}

// MARK: Recipe tags

export const tagGroups = {
  meals: ['breakfast', 'lunch', 'dinner', 'snack', 'shake', 'dessert'],
  diets: ['vegetarian', 'vegan', 'dairy-free', 'gluten-free'],
  styles: ['high-protein', 'quick', 'bulk', 'meal-prep', 'no-cook', 'budget'],
}
export const tagLabel = (t: string) => { const x = t.replace(/-/g, ' '); return x.charAt(0).toUpperCase() + x.slice(1) }
export const recipeTags = (r: Recipe) => r.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
export const hasTag = (r: Recipe, t: string) => recipeTags(r).includes(t)

/** Rounds kcal to whole, macros to one decimal, for display. */
export const k = (n: number) => String(Math.round(n))
export const g1 = (n: number) => trim(n)
