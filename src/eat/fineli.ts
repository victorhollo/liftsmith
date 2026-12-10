// Fineli, the Finnish food table: about 4000 more foods, loaded the first time you search.
import { S, Food, newId, update } from '../model'
import { query, padded, Query } from '../search'
import { FINELI_CATEGORY } from '../nutrition'

export interface FineliFood {
  id: number; nameFi: string; nameEn: string; kcal: number; protein: number; carbs: number; fat: number
  portionGrams: number; portionName: string; isLiquid: boolean; units: string
}
type Row = [string, string, number, number, number, number, number, string, number, string]

let foods: FineliFood[] = [], keys: string[] = []
let loading: Promise<void> | null = null
export const fineliReady = () => foods.length > 0

export function loadFineli(): Promise<void> {
  loading ??= import('../data/fineli.json').then(m => {
    const rows = (m.default as unknown) as Row[]
    foods = rows.map((r, id) => ({ id, nameFi: r[0], nameEn: r[1], kcal: r[2], protein: r[3], carbs: r[4], fat: r[5],
      portionGrams: r[6], portionName: r[7], isLiquid: r[8] === 1, units: r[9] }))
    keys = foods.map(f => padded(f.nameEn + ' | ' + f.nameFi))
  }).catch(e => { loading = null; throw e })
  return loading
}

/** Best matches for what was typed (empty until the table is loaded). */
export function searchFineli(typed: string, limit = 30): FineliFood[] {
  const q = query(typed)
  if (q.isEmpty || q.typedLength < 2 || !foods.length) return []
  const collect = (q: Query) => {
    const found: { score: number; len: number; f: FineliFood }[] = []
    keys.forEach((k, i) => { const s = q.score(k); if (s > 0) found.push({ score: s, len: foods[i].nameEn.length, f: foods[i] }) })
    return found
  }
  let hits = collect(q)
  if (!hits.length && q.relaxed) hits = collect(q.relaxed)
  hits.sort((a, b) => b.score - a.score || a.len - b.len)
  return hits.slice(0, limit).map(h => h.f)
}

export function fineliPreview(f: FineliFood): Food {
  return { id: -1, name: f.nameEn, category: FINELI_CATEGORY, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat,
    portionGrams: f.portionGrams > 0 ? f.portionGrams : 100, portionName: f.portionGrams > 0 ? f.portionName : '',
    isLiquid: f.isLiquid, units: f.units, isCustom: false, isFavorite: false, lastUsed: null }
}

/** Copies a Fineli food into your foods (once). */
export function importFineli(f: FineliFood): Food {
  const plain = f.nameEn, tagged = plain + ' (Fineli)'
  const named = S.foods.filter(x => x.name === plain || x.name === tagged)
  const mine = named.find(x => x.category === FINELI_CATEGORY)
  if (mine) return mine
  const food = { ...fineliPreview(f), id: newId(), name: named.length ? tagged : plain }
  update(s => { s.foods.push(food) })
  return food
}

/** One Fineli food by its row number (after loadFineli). */
export const fineliAt = (id: number): FineliFood | undefined => foods[id]
