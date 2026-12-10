// What people type vs the words the app uses: "ground beef" finds "Beef mince", "kana" finds chicken.
// A synonym only adds a way to match; the typed words always stay in play.
import groupsJson from './data/synonyms.json'

const notPlural = new Set(['fries'])

class Whole {
  mid: string; end: string
  constructor(words: string) { this.mid = ' ' + words + ' '; this.end = ' ' + words }
  found(text: string) { return text.includes(this.mid) || text.endsWith(this.end) }
}
class Part {
  prefixes: string[]; wholes: Whole[]
  constructor(words: string[]) {
    const head = words.slice(0, -1).map(w => w + ' ').join('')
    const last = words[words.length - 1] ?? ''
    const starts = [last]
    if (last.length >= 3 && last.endsWith('y')) starts.push(last.slice(0, -1) + 'ie')
    this.prefixes = starts.map(s => ' ' + head + s)
    const singles: string[] = []
    if (last.length > 4 && last.endsWith('ies') && !notPlural.has(last)) singles.push(last.slice(0, -3) + 'y')
    if (last.length > 3 && last.endsWith('es')) singles.push(last.slice(0, -2))
    if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) singles.push(last.slice(0, -1))
    this.wholes = singles.map(s => new Whole(head + s))
  }
  matches(text: string) { return this.prefixes.some(p => text.includes(p)) || this.wholes.some(w => w.found(text)) }
}
export class Term {
  parts: Part[]; needles: Whole[]
  constructor(public typed: string[], public swaps: string[], public adjacent: boolean) {
    this.parts = adjacent ? [new Part(typed)] : typed.map(t => new Part([t]))
    this.needles = swaps.flatMap(phrase => {
      const words = phrase.split(' ')
      const last = words[words.length - 1]
      if (!last) return []
      const head = words.slice(0, -1).map(w => w + ' ').join('')
      const forms = [last]
      if (last.endsWith('ies') && last.length > 4 && !notPlural.has(last)) forms.push(last.slice(0, -3) + 'y')
      else if (last.endsWith('y')) forms.push(last.slice(0, -1) + 'ies')
      else forms.push(last + 's', last + 'es')
      return forms.map(f => new Whole(head + f))
    })
  }
  matches(text: string) { return this.parts.every(p => p.matches(text)) || this.needles.some(n => n.found(text)) }
}
export class Query {
  constructor(public terms: Term[], private relaxedTerms: Term[] | null) {}
  get relaxed(): Query | null { return this.relaxedTerms ? new Query(this.relaxedTerms, null) : null }
  get isEmpty() { return this.terms.length === 0 }
  get typedLength() { return this.terms.flatMap(t => t.typed).join('').length }
  matches(text: string) { return this.terms.every(t => t.matches(text)) }
  score(text: string) { return this.matches(text) ? Math.max(this.terms.length, 1) * 2 : 0 }
  /** The strict query when anything matches it, else the relaxed one. */
  settled<T>(items: T[], text: (t: T) => string): Query {
    const r = this.relaxed
    if (!r) return this
    return items.some(i => this.matches(text(i))) ? this : r
  }
}

/** Lower case, no accents, single spaces between letters and digits. */
export function fold(text: string): string {
  const plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return plain.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
export const padded = (text: string) => ' ' + fold(text)
const hayCache = new Map<string, string>()
export function haystack(text: string): string {
  let h = hayCache.get(text)
  if (h == null) { h = padded(text); if (hayCache.size > 20000) hayCache.clear(); hayCache.set(text, h) }
  return h
}

const berries = ['strawberry', 'blueberry', 'raspberry', 'blackberry', 'cranberry']
const oneWay: Record<string, string[]> = {
  fries: ['french fries', 'ranskalaiset'],
  paprika: ['bell pepper', 'capsicum'],
  mince: ['jauheliha', 'ground meat', 'minced meat'],
  'ground meat': ['mince', 'minced meat', 'jauheliha'],
  'minced meat': ['mince', 'ground meat', 'jauheliha'],
  'meat mince': ['mince', 'jauheliha'],
  kana: ['chicken'], kanan: ['chicken'], broileri: ['chicken'], kananrinta: ['chicken breast'],
  nauta: ['beef'], naudan: ['beef'], naudanliha: ['beef'], pihvi: ['steak'],
  possu: ['pork'], sika: ['pork'], porsas: ['pork'], porsaan: ['pork'], sian: ['pork'],
  kalkkuna: ['turkey'], lammas: ['lamb'],
  lohi: ['salmon'], kirjolohi: ['trout'], kala: ['fish'], tonnikala: ['tuna'],
  turska: ['cod'], silli: ['herring'], makrilli: ['mackerel'],
  makkara: ['sausage'], kinkku: ['ham'], pekoni: ['bacon'],
  peruna: ['potato'], perunat: ['potato'], riisi: ['rice'], pasta: ['pasta'],
  makaroni: ['macaroni'], nuudeli: ['noodle'], leipa: ['bread'],
  kaura: ['oats'], kaurahiutale: ['oats'], kaurahiutaleet: ['oats'], puuro: ['porridge'], mysli: ['muesli'],
  maito: ['milk'], juusto: ['cheese'], rahka: ['quark'], kerma: ['cream'], voi: ['butter'],
  kananmuna: ['egg'], kananmunat: ['egg'], muna: ['egg'], munat: ['egg'],
  pinaatti: ['spinach'], tomaatti: ['tomato'], sipuli: ['onion'], valkosipuli: ['garlic'],
  porkkana: ['carrot'], kurkku: ['cucumber'], kukkakaali: ['cauliflower'], parsakaali: ['broccoli'],
  kaali: ['cabbage'], sieni: ['mushroom'], herkkusieni: ['mushroom'], avokado: ['avocado'],
  omena: ['apple'], banaani: ['banana'], mansikka: ['strawberry'], mustikka: ['blueberry'],
  mansikat: ['strawberry'], mustikat: ['blueberry'], vadelmat: ['raspberry'],
  vadelma: ['raspberry'], marja: berries, marjat: berries, berry: berries, berries: berries,
  appelsiini: ['orange'], sitruuna: ['lemon'],
  linssi: ['lentil'], pavut: ['bean'], papu: ['bean'], kikherne: ['chickpea'], kasvis: ['vegetable'],
  maapahkina: ['peanut'], manteli: ['almond'], pahkina: ['nut'], suklaa: ['chocolate'],
  keitto: ['soup'], salaatti: ['salad'], pannukakku: ['pancake'], jauho: ['flour'],
  sokeri: ['sugar'], oljy: ['oil'], kahvi: ['coffee'], vesi: ['water'], siipi: ['wing'],
}
const table: Record<string, string[]> = (() => {
  const t: Record<string, string[]> = {}
  for (const group of groupsJson as string[][]) for (const p of group) t[p] = [...(t[p] ?? []), ...group.filter(x => x !== p)]
  for (const [p, s] of Object.entries(oneWay)) t[p] = [...(t[p] ?? []), ...s.filter(x => x !== p)]
  for (const k of Object.keys(t)) if (!t[k].length) delete t[k]
  return t
})()

export function query(typed: string): Query {
  const words = fold(typed).split(' ').filter(Boolean)
  const strict: Term[] = [], loose: Term[] = []
  let run: string[] = []
  const flush = () => {
    if (!run.length) return
    strict.push(new Term(run, [], true))
    loose.push(...run.map(w => new Term([w], [], true)))
    run = []
  }
  let i = 0
  while (i < words.length) {
    let hit: { took: number; swaps: string[] } | null = null
    for (let n = Math.min(3, words.length - i); n >= 1; n--) {
      const s = table[words.slice(i, i + n).join(' ')]
      if (s) { hit = { took: n, swaps: s }; break }
    }
    if (!hit) { run.push(words[i]); i++; continue }
    flush()
    const ws = words.slice(i, i + hit.took)
    strict.push(new Term(ws, hit.swaps, true))
    loose.push(new Term(ws, hit.swaps, false))
    i += hit.took
  }
  flush()
  const together = strict.some(t => t.typed.length > 1)
  return new Query(strict, together ? loose : null)
}

/** Items whose text matches every typed word (or a synonym), best first, shorter names first. */
export function searchList<T>(items: T[], typed: string, text: (t: T) => string, limit = 200): T[] {
  const q0 = query(typed)
  if (q0.isEmpty) return items
  const q = q0.settled(items, t => haystack(text(t)))
  const hits: { t: T; len: number; starts: number }[] = []
  for (const t of items) {
    const h = haystack(text(t))
    if (!q.matches(h)) continue
    const first = q.terms[0]?.typed[0] ?? ''
    hits.push({ t, len: text(t).length, starts: h.startsWith(' ' + first) ? 0 : 1 })
  }
  hits.sort((a, b) => a.starts - b.starts || a.len - b.len)
  return hits.slice(0, limit).map(h => h.t)
}
