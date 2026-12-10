// Open Food Facts: packaged products by name or barcode.
import { S, Food, newId, update } from '../model'

export interface OFFProduct { code: string; name: string; brand: string; kcal: number; protein: number; carbs: number; fat: number; isLiquid: boolean }
export const offTitle = (p: OFFProduct) => (!p.brand || p.name.toLowerCase().includes(p.brand.toLowerCase()) ? p.name : `${p.brand} ${p.name}`)
export const OFF_CREDIT = 'Product data: Open Food Facts, made by its community (ODbL). Numbers come from people, so check them against the package.'

export class OFFError extends Error {}
const OFFLINE = 'Could not reach Open Food Facts. Check the internet and try again.'
const UNCLEAR = 'Open Food Facts did not answer properly. Try again in a bit.'
const FIELDS = 'code,product_name,brands,categories_tags,nutriments'

async function getJSON(url: string, signal?: AbortSignal, okBelow = 400): Promise<any> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 20_000)
  signal?.addEventListener('abort', () => ctl.abort())
  let r: Response
  try { r = await fetch(url, { signal: ctl.signal }) } catch { throw new OFFError(OFFLINE) } finally { clearTimeout(timer) }
  if (r.status >= okBelow) throw new OFFError(UNCLEAR)
  try { return await r.json() } catch { throw new OFFError(UNCLEAR) }
}

export function product(h: any): OFFProduct | null {
  const code = typeof h?.code === 'string' ? h.code : null
  const name = typeof h?.product_name === 'string' ? h.product_name.trim() : ''
  const n = h?.nutriments
  if (!code || name.length < 2 || !n || typeof n !== 'object') return null
  const v = (k: string): number | null => {
    const x = n[k]
    if (typeof x === 'number') return isFinite(x) ? x : null
    if (typeof x === 'string') { const d = Number(x.replace(',', '.')); return isFinite(d) ? d : null }
    return null
  }
  const energy = v('energy_100g')
  const kcal = v('energy-kcal_100g') ?? (energy != null ? energy / 4.184 : null)
  if (kcal == null || kcal < 0 || kcal > 900) return null
  const p = v('proteins_100g'), c = v('carbohydrates_100g'), f = v('fat_100g')
  if (p == null && c == null && f == null) return null
  const pp = p ?? 0, cc = c ?? 0, ff = f ?? 0
  if (pp < 0 || cc < 0 || ff < 0 || pp + cc + ff > 101) return null
  const brand = Array.isArray(h.brands) ? (h.brands.find((b: unknown) => typeof b === 'string' && b) ?? '') : String(h.brands ?? '').split(',')[0]
  const drink = Array.isArray(h.categories_tags) && h.categories_tags.includes('en:beverages')
  const r1 = (x: number) => Math.round(x * 10) / 10
  return { code, name, brand: String(brand).trim(), kcal: Math.round(kcal), protein: r1(pp), carbs: r1(cc), fat: r1(ff), isLiquid: drink }
}

async function fetchSearch(q: string, signal?: AbortSignal): Promise<OFFProduct[]> {
  const url = 'https://search.openfoodfacts.org/search?' + new URLSearchParams({ q, page_size: '30', fields: FIELDS })
  const root = await getJSON(url, signal)
  if (!Array.isArray(root?.hits)) throw new OFFError(UNCLEAR)
  const seen = new Set<string>(), out: OFFProduct[] = []
  for (const h of root.hits) {
    const p = product(h)
    if (!p) continue
    const key = `${p.brand.toLowerCase()}|${p.name.toLowerCase()}|${Math.trunc(p.kcal)}`
    if (!seen.has(key)) { seen.add(key); out.push(p) }
  }
  return out
}

/** Finnish products first, then the rest of the world. */
export async function searchOFF(query: string, signal?: AbortSignal): Promise<OFFProduct[]> {
  const q = query.replace(/[":()]/g, ' ').split(/\s+/).filter(Boolean).join(' ')
  if (!q) return []
  let found: OFFProduct[]
  try { found = await fetchSearch(q + ' countries_tags:"en:finland"', signal) } catch { found = await fetchSearch(q, signal) }
  if (found.length < 5) {
    const more = await fetchSearch(q, signal).catch(() => [] as OFFProduct[])
    const have = new Set(found.map(p => p.code))
    found = found.concat(more.filter(p => !have.has(p.code)))
  }
  return found.slice(0, 30)
}

/** 8-digit UPC-E to the full 12-digit code the database uses. */
export function expandUPCE(code: string): string {
  if (!/^[01]\d{7}$/.test(code)) return code
  const d = [...code].map(Number), m = d.slice(1, 7)
  let body: number[]
  switch (m[5]) {
    case 0: case 1: case 2: body = [m[0], m[1], m[5], 0, 0, 0, 0, m[2], m[3], m[4]]; break
    case 3: body = [m[0], m[1], m[2], 0, 0, 0, 0, 0, m[3], m[4]]; break
    case 4: body = [m[0], m[1], m[2], m[3], 0, 0, 0, 0, 0, m[4]]; break
    default: body = [m[0], m[1], m[2], m[3], m[4], 0, 0, 0, 0, m[5]]
  }
  const digits = [d[0], ...body]
  const sum = digits.reduce((t, x, i) => t + (i % 2 === 0 ? 3 : 1) * x, 0)
  if ((10 - (sum % 10)) % 10 !== d[7]) return code
  return [...digits, d[7]].join('')
}

export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<OFFProduct | null> {
  const digits = expandUPCE(barcode.replace(/\D/g, ''))
  if (digits.length < 6) return null
  const root = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=${FIELDS}`, signal, 500)
  if (root?.status !== 1 || !root.product) return null
  return product({ code: digits, ...root.product })
}

const words = (s: string) => new Set(s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
  .filter(w => w.length >= 2 && !/^\d+$/.test(w) && !/^\d+(ml|cl|dl|l|g|kg)$/.test(w) && !['the', 'and', 'with', 'of', 'drink', 'juoma'].includes(w)))
const isDiet = (w: Set<string>) => ['zero', 'diet', 'light', 'lite', 'max', 'sokeriton', 'sockerfri', 'kevyt', 'sugarfree'].some(x => w.has(x))
  || (w.has('sugar') && (w.has('free') || w.has('no'))) || (w.has('calories') && (w.has('no') || w.has('zero')))

/** The product a photo's printed brand and name point to, if one matches well enough. */
export function bestMatch(products: OFFProduct[], brand: string, name: string): OFFProduct | null {
  const wanted = words(brand + ' ' + name), brandWords = words(brand)
  if (!wanted.size || !brandWords.size) return null
  let best: { p: OFFProduct; score: number } | null = null
  for (const p of products.slice(0, 8)) {
    const have = words(p.brand + ' ' + p.name)
    if (![...brandWords].some(w => have.has(w)) || isDiet(wanted) !== isDiet(have)) continue
    const score = [...wanted].filter(w => have.has(w)).length / wanted.size
    if (score >= 0.6 && score > (best?.score ?? 0)) best = { p, score }
  }
  return best?.p ?? null
}

/** A food to show before it is saved. */
export function offPreview(p: OFFProduct): Food {
  return { id: -1, name: offTitle(p), category: 'My foods', kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat,
    portionGrams: 100, portionName: '', isLiquid: p.isLiquid, units: '', isCustom: true, isFavorite: false, lastUsed: null }
}
/** Saves the product as one of your foods (reuses one with the same name and calories). */
export function importOFF(p: OFFProduct): Food {
  const plain = offTitle(p)
  const named = S.foods.filter(f => f.name.startsWith(plain))
  const same = named.find(f => f.name === plain && f.kcal === p.kcal)
  if (same) return same
  const food = { ...offPreview(p), id: newId(), name: named.length ? `${plain} (${named.length + 1})` : plain }
  update(s => { s.foods.push(food) })
  return food
}
