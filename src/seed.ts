// Fills in the bundled exercises, foods and recipes; new library items reach old data by name.
import { S, Food, newId } from './model'
import exercises from './data/exercises.json'
import foods from './data/foods.json'
import recipes from './data/recipes.json'
import { looksLiquid, extraUnits, formatUnits } from './nutrition'

type FoodRow = [string, string, number, number, number, number, number, string]
interface RecipeRow { name: string; servings: number; ingredients: [string, number][]; steps: string; tags: string; minutes: number }

export function libraryFood(row: FoodRow): Food {
  const [name, category, kcal, protein, carbs, fat, portionGrams, portionName] = row
  return {
    id: newId(), name, category, kcal, protein, carbs, fat, portionGrams, portionName,
    isLiquid: looksLiquid(name, category), units: formatUnits(extraUnits(name)),
    isCustom: false, isFavorite: false, lastUsed: null, builtIn: true,
  }
}

export function seed(): boolean {
  let changed = false
  const exList = exercises as { name: string; muscle: string; timed: boolean }[]
  if (S.seeded.exercises !== exList.length || !S.exercises.length) {
    const have = new Set(S.exercises.map(e => e.name))
    for (const e of exList) if (!have.has(e.name)) {
      S.exercises.push({ id: newId(), name: e.name, muscle: e.muscle, isCustom: false, isTimed: e.timed, restSeconds: 0, note: '' })
    }
    const timed = new Set(exList.filter(e => e.timed).map(e => e.name))
    for (const e of S.exercises) if (!e.isCustom && !e.isTimed && timed.has(e.name)) e.isTimed = true
    S.seeded.exercises = exList.length
    changed = true
  }
  const foodRows = foods as FoodRow[]
  if (S.seeded.foods !== foodRows.length || !S.foods.length) {
    const have = new Set(S.foods.filter(f => !f.isCustom).map(f => f.name))
    for (const row of foodRows) if (!have.has(row[0])) S.foods.push(libraryFood(row))
    S.seeded.foods = foodRows.length
    changed = true
  }
  const recipeRows = recipes as RecipeRow[]
  if (S.seeded.recipes !== recipeRows.length || !S.recipes.some(r => r.isBuiltIn)) {
    const have = new Set(S.recipes.filter(r => r.isBuiltIn).map(r => r.name))
    const byName = new Map<string, Food>()
    for (const f of S.foods) if (!f.isCustom && !byName.has(f.name)) byName.set(f.name, f)
    for (const r of recipeRows) {
      if (have.has(r.name)) continue
      const ingredients = r.ingredients.flatMap(([name, grams], order) => {
        let f = byName.get(name)
        if (!f) {
          const row = foodRows.find(x => x[0] === name)
          if (!row) return []
          f = libraryFood(row)
          S.foods.push(f)
          byName.set(name, f)
        }
        return [{ order, food: f.id, grams }]
      })
      S.recipes.push({ id: newId(), name: r.name, servings: r.servings, steps: r.steps, isBuiltIn: true, isFavorite: false,
        tags: r.tags, minutes: r.minutes, isMix: false, ingredients })
    }
    S.seeded.recipes = recipeRows.length
    changed = true
  }
  return changed
}

/** Clears links to foods and recipes that were deleted. */
export function clearDeadLinks() {
  const foodIds = new Set(S.foods.map(f => f.id)), recipeIds = new Set(S.recipes.map(r => r.id))
  S.plan = S.plan.filter(p => (p.recipe == null || recipeIds.has(p.recipe)) && (p.food == null || foodIds.has(p.food)))
  for (const r of S.recipes) for (const i of r.ingredients) if (i.food != null && !foodIds.has(i.food)) i.food = null
  for (const e of S.entries) if (e.food != null && !foodIds.has(e.food)) e.food = null
}
