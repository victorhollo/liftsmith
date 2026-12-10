// Recipes: list with filters, a recipe page, editor, cooking mode, scaling and "what do I have?".
import { useEffect, useRef, useState } from 'preact/hooks'
import { S, Food, Recipe, ID, update, useStore, newId, foodOf, recipeOf, memo } from '../model'
import { Macros, foodMacros, total, scale, perServing, describe, methodSteps, recipeNote, recipeTags, tagGroups, tagLabel, meals, namedUnits, Unit } from '../nutrition'
import { query, haystack, padded, searchList } from '../search'
import { clearDeadLinks } from '../seed'
import { fixed, trim, whole, now, startOfDay, toDateInput, fromDateInput } from '../util'
import { Icon, Card, NavBar, SearchField, SheetBody, SheetHead, Seg, Stepper, Toggle, actionSheet, confirmDialog, openSheet, push, pop, toast } from '../ui'
import { beep, unlockAudio } from '../timer'
import { openStack, SheetNav, StackHead } from './stack'
import { openFoodPicker, AmountPage, macroLine, MACRO_COLORS } from './picker'
import { addEntry } from './diary'
import { openRecipeIdeas } from './ideas'

const mealForNow = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3 }
const g1 = (v: number) => (v === Math.round(v) ? String(whole(v)) : fixed(v, 1))
const amountText = (food: Food | undefined, grams: number) => (food ? describe(food, grams) : `${g1(grams)} g`)
const sortedIngredients = (r: Recipe) => [...r.ingredients].sort((a, b) => a.order - b.order)

// MARK: Main ingredients and food words

interface Main { key: string; title: string; words: string[]; not?: string[] }
export const MAINS: Main[] = [
  { key: 'chicken', title: 'Chicken', words: ['chicken'] },
  { key: 'beef', title: 'Beef', words: ['beef', 'steak'] },
  { key: 'groundbeef', title: 'Ground beef', words: ['beef mince'] },
  { key: 'mince', title: 'Ground meat', words: ['mince'] },
  { key: 'pork', title: 'Pork', words: ['pork', 'bacon', 'ham', 'sausage', 'salami'], not: ['hamburger'] },
  { key: 'turkey', title: 'Turkey', words: ['turkey'] },
  { key: 'salmon', title: 'Salmon', words: ['salmon'] },
  { key: 'fish', title: 'Fish', words: ['salmon', 'tuna', 'cod', 'shrimp', 'sardine', 'mackerel', 'fish', 'herring', 'trout'] },
  { key: 'tuna', title: 'Tuna', words: ['tuna'] },
  { key: 'shrimp', title: 'Shrimp', words: ['shrimp', 'prawn'] },
  { key: 'egg', title: 'Egg', words: ['egg'], not: ['eggplant'] },
  { key: 'tofu', title: 'Tofu', words: ['tofu', 'tempeh', 'edamame'] },
  { key: 'beans', title: 'Lentils and beans', words: ['lentil', 'chickpea', 'bean', 'hummus'], not: ['green'] },
  { key: 'pasta', title: 'Pasta', words: ['pasta', 'spaghetti', 'macaroni', 'lasagne', 'noodle'] },
  { key: 'rice', title: 'Rice', words: ['rice'], not: ['cake'] },
  { key: 'potato', title: 'Potato', words: ['potato', 'fries'], not: ['chips'] },
  { key: 'oats', title: 'Oats', words: ['oats', 'oat', 'porridge', 'muesli', 'granola'], not: ['milk'] },
  { key: 'dairy', title: 'Milk, yogurt, cottage cheese', words: ['milk', 'yogurt', 'yoghurt', 'skyr', 'quark', 'cottage'], not: ['oat', 'soy', 'chocolate', 'almond', 'coconut', 'cashew', 'hazelnut', 'hemp'] },
  { key: 'cheese', title: 'Cheese', words: ['cheese', 'mozzarella', 'parmesan'] },
  { key: 'banana', title: 'Banana', words: ['banana'] },
  { key: 'berries', title: 'Berries', words: ['strawberr', 'blueberr', 'raspberr', 'cranberr', 'berr'] },
  { key: 'peanut', title: 'Peanut butter', words: ['peanut butter'] },
  { key: 'protein', title: 'Protein powder', words: ['whey', 'casein', 'protein powder', 'mass gainer'] },
  { key: 'lamb', title: 'Lamb', words: ['lamb'] },
  { key: 'sausage', title: 'Sausage', words: ['sausage'] },
]
const STAPLES = new Set(['chicken', 'beef', 'egg', 'pasta', 'rice', 'potato', 'oats', 'banana', 'tofu'])
/** The name before the first comma, as " word word ". */
export function foodWords(name: string) {
  const head = name.toLowerCase().split(',')[0] ?? ''
  return ' ' + head.split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ') + ' '
}
export const mainMatches = (m: Main, name: string) => {
  const t = foodWords(name)
  return m.words.some(w => t.includes(' ' + w)) && !(m.not ?? []).some(w => t.includes(' ' + w))
}
export function isPantry(name: string) {
  const t = foodWords(name)
  if (t.includes(' in oil ') || t.includes(' in water ') || t.includes(' bell ')) return false
  const basics = [' oil ', ' salt ', ' butter ', ' margarine ', ' water ', ' pepper ', ' spice', ' spices ', ' curry ', ' herb', ' vinegar ', ' sugar ']
  return basics.some(b => t.includes(b)) && !t.includes(' peanut ') && !t.includes(' almond ')
}
export const shortFood = (name: string) => (name.split(',')[0] ?? name).trim()
const hasMain = (r: Recipe, m: Main) => r.ingredients.some(i => { const f = foodOf(i.food); return f ? mainMatches(m, f.name) : false })

// MARK: Filter and search

type Sort = 'name' | 'protein' | 'kcal' | 'proteinDensity' | 'quickest'
const SORTS: [Sort, string][] = [['name', 'A to Z'], ['protein', 'Protein per serving'], ['kcal', 'Calories per serving'], ['proteinDensity', 'Protein per 100 kcal'], ['quickest', 'Quickest']]
interface Filter { tags: string[]; mains: string[]; sort: Sort }
const blank = (sort: Sort = 'name'): Filter => ({ tags: [], mains: [], sort })
const toggled = (xs: string[], x: string) => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x])

const searchIndex = () => memo('recipeIndex', () => {
  const m = new Map<ID, { name: string; nameTags: string; all: string }>()
  for (const r of S.recipes) {
    const name = haystack(r.name), nameTags = name + haystack(r.tags)
    m.set(r.id, { name, nameTags, all: nameTags + ' ' + r.ingredients.map(i => { const f = foodOf(i.food); return f ? haystack(f.name) : '' }).join(' ') })
  }
  return m
})

function applyFilter(f: Filter, typed: string): Recipe[] {
  const index = searchIndex()
  const pickedMeals = f.tags.filter(t => tagGroups.meals.includes(t))
  const pickedOther = f.tags.filter(t => !pickedMeals.includes(t))
  const pickedMains = MAINS.filter(m => f.mains.includes(m.key))
  const chosen = S.recipes.filter(r => {
    const tags = recipeTags(r)
    if (pickedMeals.length && !pickedMeals.some(t => tags.includes(t))) return false
    if (!pickedOther.every(t => tags.includes(t))) return false
    return !pickedMains.length || pickedMains.some(m => hasMain(r, m))
  })
  const q = query(typed).settled(chosen, r => index.get(r.id)!.all)
  const tier = new Map<ID, number>()
  const kept = chosen.filter(r => {
    if (q.isEmpty) return true
    const e = index.get(r.id)!
    if (!q.matches(e.all)) return false
    tier.set(r.id, q.matches(e.name) ? 0 : q.matches(e.nameTags) ? 1 : 2)
    return true
  })
  const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  const ranked = (v: (r: Recipe) => number) => kept.map(r => [r, v(r)] as const).sort((a, b) => (a[1] !== b[1] ? b[1] - a[1] : byName(a[0], b[0]))).map(x => x[0])
  switch (f.sort) {
    case 'name': return kept.sort((a, b) => (tier.get(a.id) ?? 2) - (tier.get(b.id) ?? 2) || byName(a, b))
    case 'protein': return ranked(r => perServing(r).protein)
    case 'kcal': return ranked(r => perServing(r).kcal)
    case 'proteinDensity': return ranked(r => { const m = perServing(r); return m.kcal > 0 ? m.protein / m.kcal : 0 })
    case 'quickest': return kept.sort((a, b) => (a.minutes > 0 ? a.minutes : 1e9) - (b.minutes > 0 ? b.minutes : 1e9) || byName(a, b))
  }
}

let saved: { filter: Filter; search: string } = { filter: blank(), search: '' }

export function RecipesPage() {
  useStore()
  const [filter, setFilter] = useState(saved.filter)
  const [search, setSearch] = useState(saved.search)
  const [typed, setTyped] = useState(saved.search.trim())
  const [open, setOpen] = useState(false)
  useEffect(() => { saved = { filter, search } }, [filter, search])
  useEffect(() => {
    const t = setTimeout(() => setTyped(search.trim()), search.trim() ? 200 : 0)
    return () => clearTimeout(t)
  }, [search])
  const shown = applyFilter(filter, typed)
  const plain = !filter.tags.length && !filter.mains.length && filter.sort === 'name' && !typed
  const active = filter.tags.length + filter.mains.length
  const canClear = active > 0 || !!typed || !!search
  const starred = shown.filter(r => r.isFavorite)
  const chip = (title: string, on: boolean, run: () => void) => <button class={'pill' + (on ? ' on' : ' plain')} onClick={run}>{title}</button>
  return (
    <>
      <div class="hstack" style="gap:6px">
        <div class="grow"><SearchField value={search} onInput={setSearch} placeholder="Search recipes or ingredients" /></div>
      </div>
      <div class="chips" style="margin-bottom:10px">
        <button class="pill" onClick={() => openRecipeIdeas()}><Icon name="sparkles" size={15} />AI ideas</button>
        <button class="pill" onClick={() => push(() => <FindByIngredient />)}><Icon name="search" size={15} />What do I have?</button>
        <button class="pill" onClick={() => openRecipeEditor(undefined, r => push(() => <RecipeDetail id={r.id} />))}><Icon name="plus" size={15} />New recipe</button>
      </div>
      {S.recipes.length === 0 ? <div class="empty">No recipes yet.<br />Tap New recipe to make your first one.</div> : (
        <>
          <div class="hstack small" style="margin:0 4px 8px;gap:12px">
            <span class="sub">{shown.length} recipe{shown.length === 1 ? '' : 's'}</span>
            <span class="spacer" />
            {canClear && <button class="link" onClick={() => { setFilter(blank(filter.sort)); setSearch(''); setTyped('') }}>Clear</button>}
            <button class="link hstack" style="gap:4px" onClick={() => actionSheet({
              title: 'Sort recipes',
              actions: SORTS.map(([s, t]) => ({ label: (filter.sort === s ? '✓ ' : '') + t, run: () => setFilter({ ...filter, sort: s }) })),
            })}><Icon name="swap" size={14} />{filter.sort === 'name' ? 'Sort' : SORTS.find(s => s[0] === filter.sort)![1]}</button>
            <button class="link hstack" style="gap:4px" onClick={() => setOpen(!open)}><Icon name="filter" size={14} />Filter{active ? ` (${active})` : ''}</button>
          </div>
          {open && (
            <Card>
              <div class="chips wrap" style="margin-bottom:8px">{tagGroups.meals.map(t => chip(tagLabel(t), filter.tags.includes(t), () => setFilter({ ...filter, tags: toggled(filter.tags, t) })))}</div>
              <div class="chips wrap" style="margin-bottom:10px">{[...tagGroups.diets, ...tagGroups.styles].map(t => chip(tagLabel(t), filter.tags.includes(t), () => setFilter({ ...filter, tags: toggled(filter.tags, t) })))}</div>
              <div class="caption" style="margin-bottom:6px">Main ingredient</div>
              <div class="chips wrap">{MAINS.map(m => chip(m.title, filter.mains.includes(m.key), () => setFilter({ ...filter, mains: toggled(filter.mains, m.key) })))}</div>
            </Card>
          )}
          {starred.length > 0 && plain && <><div class="section-label">Favourites</div><RecipeRows items={starred} /></>}
          <div class="section-label">{plain ? 'All recipes' : 'Results'}</div>
          {shown.length ? <RecipeRows items={shown} /> : <div class="empty">No recipe matches.<br />Try fewer filters, or tap Clear.</div>}
        </>
      )}
    </>
  )
}

function RecipeRows({ items }: { items: Recipe[] }) {
  return (
    <div class="list">{items.slice(0, 300).map(r => (
      <button class="row" onClick={() => push(() => <RecipeDetail id={r.id} />)}>
        <div class="grow">
          <div class="hstack" style="gap:6px"><span>{r.name}</span>{r.isFavorite && <Icon name="star" size={13} fill="currentColor" class="gold" />}</div>
          <div class="caption">{macroLine(perServing(r))} per serving{r.minutes > 0 ? ` · ${r.minutes} min` : ''}</div>
        </div>
        <Icon name="chevronRight" size={18} class="chev" />
      </button>
    ))}</div>
  )
}

// MARK: Recipe page

export function RecipeDetail({ id }: { id: ID }) {
  useStore()
  const r = recipeOf(id)
  if (!r) return <div class="screen with-bar"><NavBar title="Recipe" /><div class="empty">This recipe was deleted.</div></div>
  const m = perServing(r)
  const steps = methodSteps(r)
  const note = recipeNote(r)
  const tags = recipeTags(r)
  const menu = () => actionSheet({
    title: r.name,
    actions: [
      { label: r.isFavorite ? 'Remove star' : 'Star', run: () => update(() => { r.isFavorite = !r.isFavorite }) },
      ...(!r.isBuiltIn ? [{ label: 'Edit', run: () => openRecipeEditor(r) }] : []),
      { label: 'Make my own copy', run: () => { const c = copyRecipe(r, r.name + ' (copy)'); pop(); setTimeout(() => push(() => <RecipeDetail id={c.id} />), 60) } },
      ...(!r.isBuiltIn ? [{ label: 'Delete', danger: true, run: async () => {
        if (await confirmDialog({ title: 'Delete this recipe?', ok: 'Delete recipe', danger: true })) {
          pop()
          setTimeout(() => update(s => { s.recipes = s.recipes.filter(x => x !== r); clearDeadLinks() }), 60)
        }
      } }] : []),
    ],
  })
  return (
    <div class="screen with-bar">
      <NavBar title="" right={<button class="iconbtn" aria-label="More" onClick={menu}><Icon name="more" /></button>} />
      <h1 class="bigtitle" style="font-size:28px">{r.name}</h1>
      {tags.length > 0 && <div class="chips wrap" style="margin:-4px 0 12px">{tags.map(t => <span class="tag">{tagLabel(t)}</span>)}{r.minutes > 0 && <span class="tag">{r.minutes} min</span>}</div>}
      <Card>
        <div class="sub small">Per serving</div>
        <div style="font-family:var(--round);font-size:30px;margin:2px 0 10px">{whole(m.kcal)} kcal</div>
        <div class="stat-grid" style="margin-bottom:10px">
          {([['Protein', m.protein, MACRO_COLORS.protein], ['Carbs', m.carbs, MACRO_COLORS.carbs], ['Fat', m.fat, MACRO_COLORS.fat]] as const).map(([t, v, c]) => (
            <div class="stat" style={{ borderTop: `3px solid ${c}` }}><div class="v">{whole(v)} g</div><div class="l">{t}</div></div>
          ))}
        </div>
        <div class="caption">Makes {r.servings} serving{r.servings === 1 ? '' : 's'}</div>
      </Card>
      <button class="btn" onClick={() => openSheet(close => <AddToDiarySheet r={r} close={close} />)}><Icon name="plus" />Add to diary</button>
      {note && <p class="caption" style="margin:10px 4px 0">{note}</p>}
      <div class="hstack" style="gap:10px;margin:12px 0 4px">
        <button class="btn secondary" style="flex:1;white-space:nowrap;padding:15px 10px" onClick={() => openCooking(r)}><Icon name="flame" size={18} />Start cooking</button>
        <button class="btn secondary" style="flex:1;white-space:nowrap;padding:15px 10px" onClick={() => openScale(r)}><Icon name="sliders" size={18} />Scale</button>
      </div>
      <div class="section-label">Ingredients</div>
      <div class="list">
        {sortedIngredients(r).map(i => { const f = foodOf(i.food); return (
          <div class="row"><span class="grow">{f?.name ?? 'Deleted food'}</span><span class="sub">{amountText(f, i.grams)}</span></div>
        ) })}
        {r.ingredients.length === 0 && <div class="row sub">No ingredients</div>}
      </div>
      {steps.length > 0 && (
        <>
          <div class="section-label">Method</div>
          <Card>{steps.map((s, n) => <div class="step"><span class="n">{n + 1}</span><span>{s}</span></div>)}</Card>
        </>
      )}
    </div>
  )
}

function copyRecipe(r: Recipe, name: string, grams?: (orig: number, food: Food | undefined) => number): Recipe {
  const c: Recipe = { id: newId(), name, servings: r.servings, steps: r.steps, isBuiltIn: false, isFavorite: false, tags: r.tags, minutes: r.minutes, isMix: r.isMix,
    ingredients: r.ingredients.map(i => ({ order: i.order, food: i.food, grams: grams ? grams(i.grams, foodOf(i.food)) : i.grams })) }
  update(s => { s.recipes.push(c) })
  return c
}

function AddToDiarySheet({ r, close }: { r: Recipe; close: () => void }) {
  const [meal, setMeal] = useState(mealForNow())
  const [servings, setServings] = useState(1)
  const done = useRef(false)
  return (
    <>
      <SheetHead title="Add to diary" left={<button class="navbtn" onClick={close}>Close</button>} />
      <SheetBody>
        <p class="sub" style="margin-bottom:10px">{r.name}</p>
        <Seg options={[0, 1, 2, 3]} value={meal} onChange={setMeal} labels={m => meals[m].title} />
        <div class="hstack" style="justify-content:space-between;margin:6px 0 10px">
          <span>{trim(servings)} serving{servings === 1 ? '' : 's'}</span>
          <Stepper value={servings} min={0.5} max={10} step={0.5} onChange={setServings} format={v => trim(v)} />
        </div>
        <p class="sub small" style="margin-bottom:16px">{macroLine(scale(perServing(r), servings))}</p>
        <button class="btn" onClick={() => {
          if (done.current) return
          done.current = true
          addEntry(now(), meal, r.name, servings, scale(perServing(r), servings), null, true)
          close()
          toast(`Added to ${meals[meal].title}`)
        }}>Add</button>
      </SheetBody>
    </>
  )
}

// MARK: Editor

interface Line { key: number; food: Food; grams: number }

export function openRecipeEditor(recipe?: Recipe, onSaved?: (r: Recipe) => void) {
  openStack(nav => <RecipeEditor nav={nav} recipe={recipe} onSaved={onSaved} />)
}

function RecipeEditor({ nav, recipe, onSaved }: { nav: SheetNav; recipe?: Recipe; onSaved?: (r: Recipe) => void }) {
  const keyRef = useRef(0)
  const [name, setName] = useState(recipe?.name ?? '')
  const [servings, setServings] = useState(recipe?.servings ?? 2)
  const [steps, setSteps] = useState(recipe?.steps ?? '')
  const [lines, setLines] = useState<Line[]>(() => recipe ? sortedIngredients(recipe).flatMap(i => {
    const f = foodOf(i.food)
    return f ? [{ key: ++keyRef.current, food: f, grams: i.grams }] : []
  }) : [])
  const saving = useRef(false)
  const sum = total(lines.map(l => foodMacros(l.food, l.grams)))
  const valid = name.trim() !== '' && lines.length > 0
  const save = () => {
    if (!valid || saving.current) return
    saving.current = true
    let target = recipe
    update(s => {
      if (!target) {
        target = { id: newId(), name: '', servings: 2, steps: '', isBuiltIn: false, isFavorite: false, tags: '', minutes: 0, isMix: false, ingredients: [] }
        s.recipes.push(target)
      }
      target.name = name.trim()
      target.servings = servings
      target.steps = steps
      target.ingredients = lines.map((l, n) => ({ order: n, food: l.food.id, grams: l.grams }))
    })
    nav.close()
    onSaved?.(target!)
  }
  const change = (l: Line) => nav.push(n => (
    <AmountPage nav={n} food={l.food} grams={l.grams} button="Save"
      note={<button class="btn danger small" style="margin-bottom:14px" onClick={() => { setLines(ls => ls.filter(x => x.key !== l.key)); n.pop() }}><Icon name="trash" size={16} />Remove ingredient</button>}
      onSave={g => { setLines(ls => ls.map(x => (x.key === l.key ? { ...x, grams: g } : x))); n.pop() }} />
  ))
  return (
    <>
      <StackHead nav={nav} closeLabel="Cancel" title={recipe ? 'Edit recipe' : 'New recipe'} right={<button class="navbtn strong" disabled={!valid} onClick={save}>Save</button>} />
      <SheetBody>
        <div class="section-label">Name</div>
        <div class="list"><div class="formrow"><input class="wide" style="width:100%" placeholder="e.g. Sunday chili" maxLength={80} value={name} onInput={e => setName((e.target as HTMLInputElement).value)} /></div></div>
        <div class="section-label">Ingredients</div>
        <div class="list">
          {lines.map(l => (
            <button class="row" onClick={() => change(l)}><span class="grow">{l.food.name}</span><span class="sub">{describe(l.food, l.grams)}</span></button>
          ))}
          <button class="row olive" onClick={() => openFoodPicker({ title: 'Add ingredient', onPick: (f, g) => setLines(ls => [...ls, { key: ++keyRef.current, food: f, grams: g }]) })}>
            <Icon name="plus" size={18} />Add ingredient
          </button>
        </div>
        <div class="list">
          <div class="formrow"><label>Makes {servings} serving{servings === 1 ? '' : 's'}</label><Stepper bare value={servings} min={1} max={20} onChange={setServings} /></div>
          {lines.length > 0 && <div class="formrow caption">Per serving: {macroLine(scale(sum, 1 / servings))}</div>}
        </div>
        <div class="section-label">Method (one step per line)</div>
        <textarea class="field" rows={6} value={steps} onInput={e => setSteps((e.target as HTMLTextAreaElement).value)} />
      </SheetBody>
    </>
  )
}

// MARK: Scaling

const PIECE_WORDS = new Set(['piece', 'egg', 'slice', 'bun', 'roll', 'cookie', 'banana', 'apple', 'bar', 'tortilla', 'wrap', 'patty', 'sausage'])
const pieceUnit = (f?: Food): Unit | undefined => (f ? namedUnits(f).find(u => PIECE_WORDS.has(u.name.toLowerCase())) : undefined)
export function scaledGrams(orig: number, factor: number, food?: Food) {
  if (factor === 1) return orig
  const raw = orig * factor
  const u = pieceUnit(food)
  if (u && orig / u.grams >= 0.75) return Math.max(1, Math.round(raw / u.grams)) * u.grams
  if (raw < 30) return Math.max(1, Math.round(raw))
  return Math.round(raw / 5) * 5
}
function scaledServing(r: Recipe, factor: number): Macros {
  return scale(total(r.ingredients.map(i => { const f = foodOf(i.food); return f ? foodMacros(f, scaledGrams(i.grams, factor, f)) : { kcal: 0, protein: 0, carbs: 0, fat: 0 } })), 1 / Math.max(r.servings, 1))
}
type Metric = 'kcal' | 'protein'
const metricValue = (m: Metric, x: Macros) => (m === 'kcal' ? x.kcal : x.protein)
function findFactor(r: Recipe, metric: Metric, target: number): number | null {
  const current = metricValue(metric, scaledServing(r, 1))
  if (!(current > 0) || !(target > 0)) return null
  const f0 = target / current
  let best = f0, bestKey: [number, number] = [Infinity, Infinity]
  for (let k = -60; k <= 60; k++) {
    const f = f0 * (1 + k * 0.0025)
    if (f <= 0) continue
    const err = Math.abs(metricValue(metric, scaledServing(r, f)) - target)
    const key: [number, number] = [Math.round(err * 100) / 100, Math.abs(f - f0)]
    if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) { bestKey = key; best = f }
  }
  return best
}

function openScale(r: Recipe) {
  openSheet(close => <ScaleSheet r={r} close={close} />, { full: true })
}

function ScaleSheet({ r, close }: { r: Recipe; close: () => void }) {
  const [metric, setMetric] = useState<Metric>('kcal')
  const original = scaledServing(r, 1)
  const startFor = (m: Metric) => { const v = metricValue(m, original), step = m === 'kcal' ? 10 : 5; return String(Math.max(whole(Math.round(v / step) * step), 1)) }
  const [text, setText] = useState(startFor('kcal'))
  const [servings, setServings] = useState(Math.max(r.servings, 1))
  const [once, setOnce] = useState(false)
  const [meal, setMeal] = useState(mealForNow())
  const [planDay, setPlanDay] = useState(startOfDay(now()))
  const done = useRef(false)
  const target = text ? Number(text) : null
  const factor = target && target > 0 ? findFactor(r, metric, target) : null
  const usable = factor != null && factor >= 0.2 && factor <= 5
  const scaled = scaledServing(r, factor ?? 1)
  const servingsFactor = Math.round((original.kcal > 0 ? scaled.kcal / original.kcal : factor ?? 1) * 100) / 100
  const f = usable ? factor! : 1
  const k = servings / Math.max(r.servings, 1)
  const logOnce = () => {
    if (done.current || !usable) return
    done.current = true
    addEntry(now(), meal, r.name, servingsFactor, scaled, null, true)
    close(); toast(`Added to ${meals[meal].title}`)
  }
  const planOnce = () => {
    if (done.current || !usable) return
    done.current = true
    update(s => { s.plan.push({ id: newId(), date: startOfDay(planDay), meal, servings: servingsFactor, recipe: r.id, food: null, grams: 0, logged: false }) })
    close(); toast('Added to plan')
  }
  const saveCopy = () => {
    if (done.current || !usable || !target) return
    done.current = true
    const label = metric === 'kcal' ? `${Math.round(target)} kcal` : `${Math.round(target)} g protein`
    const c = copyRecipe(r, `${r.name} (${label})`, (g, food) => scaledGrams(g, factor!, food))
    close()
    pop()
    setTimeout(() => push(() => <RecipeDetail id={c.id} />), 60)
  }
  return (
    <>
      <SheetHead title="Scale recipe" left={<button class="navbtn" onClick={close}>Close</button>} />
      <SheetBody>
        <Card>
          <div class="card-title">Scale to my target</div>
          <Seg options={['kcal', 'protein'] as Metric[]} value={metric} onChange={m => { setMetric(m); setText(startFor(m)) }} labels={m => (m === 'kcal' ? 'Calories' : 'Protein')} />
          <div class="hstack" style="gap:8px;margin-bottom:8px">
            <input class="field" inputMode="numeric" style="width:110px" value={text} onInput={e => setText((e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 5))} />
            <span class="sub">{metric === 'kcal' ? 'kcal' : 'g protein'} per serving</span>
          </div>
          <p class="caption">Every ingredient is multiplied by the same number, then rounded to 5 g (1 g for small amounts, whole pieces for eggs and the like).</p>
        </Card>
        <Card>
          <div class="sub small">New per serving</div>
          {factor == null ? <p style="margin-top:6px">{metric === 'protein' && original.protein <= 0 ? 'This recipe has no protein to scale.' : 'Type a target above.'}</p> : (
            <>
              <div style="font-family:var(--round);font-size:26px;margin:4px 0">{whole(scaled.kcal)} kcal</div>
              <div class="small">Protein {whole(scaled.protein)} g · Carbs {whole(scaled.carbs)} g · Fat {whole(scaled.fat)} g</div>
              <div class="caption" style="margin-top:4px">{fixed(factor, 2)} times the recipe</div>
              {!usable && <div class="caption red" style="margin-top:4px">That is too far from this recipe. Pick a closer target.</div>}
            </>
          )}
        </Card>
        <Card>
          <div class="hstack" style="justify-content:space-between;margin-bottom:6px"><span class="card-title" style="margin:0">Ingredients</span></div>
          <div class="hstack" style="justify-content:space-between;margin-bottom:6px">
            <span class="small">For {servings} serving{servings === 1 ? '' : 's'}</span>
            <Stepper value={servings} min={1} max={50} onChange={setServings} />
          </div>
          <p class="caption" style="margin-bottom:8px">Only changes the amounts below, for shopping or batch cooking. The saved recipe, Use once and Add to plan stay at one serving of the recipe.</p>
          {sortedIngredients(r).map(i => { const food = foodOf(i.food); const g = scaledGrams(i.grams, f, food) * k; return (
            <div class="hstack small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="grow">{food?.name ?? 'Deleted food'}</span><span class="sub">{food ? describe(food, g) : `${trim(g)} g`}</span></div>
          ) })}
        </Card>
        {once && (
          <Card>
            <div class="card-title">Use once: one scaled serving</div>
            <Seg options={[0, 1, 2, 3]} value={meal} onChange={setMeal} labels={m => meals[m].title} />
            <button class="btn" disabled={!usable} onClick={logOnce}>Add to diary (today)</button>
            <div class="hstack" style="gap:8px;margin:12px 0 8px"><span class="small grow">Plan for</span>
              <input class="field" type="date" style="width:auto" value={toDateInput(planDay)} onChange={e => { const v = (e.target as HTMLInputElement).value; if (v) setPlanDay(fromDateInput(v)) }} />
            </div>
            <button class="btn secondary" disabled={!usable} onClick={planOnce}>Add to plan</button>
          </Card>
        )}
        <button class="btn secondary" disabled={!usable} onClick={() => setOnce(!once)}>Use once</button>
        <button class="btn" style="margin-top:10px" disabled={!usable} onClick={saveCopy}>Save as my own copy</button>
      </SheetBody>
    </>
  )
}

// MARK: Cooking mode

export function findTimes(step: string): number[] {
  const re = /(\d+(?:[.,]\d+)?)\s*(?:(?:-|–|—|to)\s*(\d+(?:[.,]\d+)?)\s*)?(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi
  const out: number[] = []
  for (const m of step.matchAll(re)) {
    const unit = m[3].toLowerCase(), k = unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1
    const secs = [m[1], m[2]].filter(Boolean).map(x => Math.round(Math.min(Number(x!.replace(',', '.')) * k, 1_000_000)))
    for (const s of [...new Set(secs.filter(s => s >= 1 && s <= 86_400))].sort((a, b) => a - b)) out.push(s)
  }
  return out
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function openCooking(r: Recipe) {
  openSheet(close => <Cooking r={r} close={close} />, { full: true })
}

interface CookTimer { id: number; label: string; start: number; end: number; finished: boolean }

function Cooking({ r, close }: { r: Recipe; close: () => void }) {
  const steps = methodSteps(r)
  const ingredients = sortedIngredients(r)
  const last = steps.length + 1
  const [page, setPage] = useState(0)
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const [timers, setTimers] = useState<CookTimer[]>([])
  const [servings, setServings] = useState(1)
  const [meal, setMeal] = useState(mealForNow())
  const [, setTick] = useState(0)
  const logged = useRef(false)
  const timerId = useRef(0)
  useEffect(() => {
    let lock: any = null
    ;(navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l }).catch(() => {})
    const t = setInterval(() => {
      setTick(x => x + 1)
      setTimers(ts => {
        let rang = false
        const next = ts.map(x => (!x.finished && x.end <= Date.now() ? (rang = true, { ...x, finished: true }) : x))
        if (rang && document.visibilityState === 'visible') beep()
        return rang ? next : ts
      })
    }, 500)
    return () => { clearInterval(t); lock?.release?.().catch(() => {}) }
  }, [])
  const startTimer = (secs: number, label: string) => {
    unlockAudio()
    setTimers(ts => ts.some(x => x.label === label && !x.finished && Date.now() - x.start < 1500) ? ts
      : [...ts, { id: ++timerId.current, label, start: Date.now(), end: Date.now() + secs * 1000, finished: false }])
  }
  const counter = page === 0 ? 'Ingredients' : page === last ? 'Done' : `Step ${page} of ${steps.length}`
  const log = () => {
    if (logged.current) return
    logged.current = true
    addEntry(now(), meal, r.name, servings, scale(perServing(r), servings), null, true)
    close(); toast(`Added to ${meals[meal].title}`)
  }
  return (
    <div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="hstack" style="padding:10px 12px 6px">
        <button class="iconbtn" aria-label="Close" onClick={close}><Icon name="x" /></button>
        <div class="grow center"><div>{counter}</div><div class="caption ellipsis">{r.name}</div></div>
        <span style="width:40px" />
      </div>
      <div style="margin:0 16px 8px"><div class="bar-track"><div class="bar-fill" style={{ width: `${(page / last) * 100}%`, background: 'var(--olive)' }} /></div></div>
      {timers.length > 0 && (
        <div style="margin:0 16px 8px" class="vstack">
          {timers.map(t => (
            <div class="hstack card" style="padding:8px 12px;margin:0;gap:10px">
              <Icon name={t.finished ? 'bell' : 'timer'} class={t.finished ? 'gold' : 'olive'} />
              <span class="grow small">{t.label}</span>
              <span style="font-family:var(--round)" class={t.finished ? 'gold' : ''}>{t.finished ? 'Done' : clock(Math.max(0, Math.ceil((t.end - Date.now()) / 1000)))}</span>
              <button class="iconbtn" aria-label="Cancel timer" onClick={() => setTimers(ts => ts.filter(x => x.id !== t.id))}><Icon name="x" size={18} /></button>
            </div>
          ))}
        </div>
      )}
      <div class="sheet-body" style="flex:1;overflow:auto">
        {page === 0 && (
          <>
            <h2 style="font-size:28px;margin-bottom:14px">Get these ready</h2>
            {ingredients.map((i, n) => { const on = ticked.has(n), f = foodOf(i.food); return (
              <button class="hstack" style="gap:14px;padding:10px 0;width:100%;text-align:left" onClick={() => { const s = new Set(ticked); on ? s.delete(n) : s.add(n); setTicked(s) }}>
                <Icon name={on ? 'check' : 'circleDots'} size={24} class={on ? 'olive' : 'faint'} />
                <div style={{ textDecoration: on ? 'line-through' : 'none', opacity: on ? 0.55 : 1 }}>
                  <div style="font-size:19px">{f?.name ?? 'Deleted food'}</div>
                  <div class="sub small">{amountText(f, i.grams)}</div>
                </div>
              </button>
            ) })}
          </>
        )}
        {page > 0 && page < last && (
          <>
            <p style="font-size:24px;line-height:1.4;margin-bottom:24px">{steps[page - 1]}</p>
            {findTimes(steps[page - 1]).map(s => (
              <button class="btn secondary" style="margin-bottom:10px" onClick={() => startTimer(s, `Step ${page}`)}><Icon name="timer" />Start {clock(s)} timer</button>
            ))}
          </>
        )}
        {page === last && (
          <>
            <h2 style="font-size:32px;margin-bottom:6px">All done</h2>
            <p class="sub" style="margin-bottom:14px">How much did you eat?</p>
            <Seg options={[0, 1, 2, 3]} value={meal} onChange={setMeal} labels={m => meals[m].title} />
            <div class="hstack" style="justify-content:space-between;margin:6px 0 10px">
              <span>{trim(servings)} serving{servings === 1 ? '' : 's'}</span>
              <Stepper value={servings} min={0.5} max={10} step={0.5} onChange={setServings} format={v => trim(v)} />
            </div>
            <p class="sub small" style="margin-bottom:16px">{macroLine(scale(perServing(r), servings))}</p>
            <button class="btn" onClick={log}>Done - log it</button>
            <button class="btn secondary" style="margin-top:10px" onClick={close}>Close without logging</button>
          </>
        )}
      </div>
      <div class="hstack" style="gap:12px;padding:10px 16px calc(12px + env(safe-area-inset-bottom))">
        <button class="btn secondary" style="flex:1" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="chevronLeft" />Back</button>
        <button class="btn" style="flex:1" disabled={page === last} onClick={() => setPage(page + 1)}>Next<Icon name="chevronRight" /></button>
      </div>
    </div>
  )
}

// MARK: What do I have?

interface Match { r: Recipe; have: number; total: number; missing: string[]; percent: number }
function rankMatches(home: Food[], onlyComplete: boolean): Match[] {
  if (!home.length) return []
  const ids = new Set(home.map(f => f.id)), names = new Set(home.map(f => foodWords(f.name)))
  const staples = MAINS.filter(m => STAPLES.has(m.key))
  const homeStaples = new Set(home.flatMap(f => staples.filter(m => mainMatches(m, f.name)).map(m => m.key)))
  const atHome = (f: Food) => ids.has(f.id) || names.has(foodWords(f.name)) || staples.some(m => homeStaples.has(m.key) && mainMatches(m, f.name))
  const out: Match[] = []
  for (const r of S.recipes) {
    const needed = sortedIngredients(r).map(i => foodOf(i.food)).filter((f): f is Food => !!f && !isPantry(f.name))
    if (!needed.length) continue
    const missing: string[] = []
    let have = 0
    for (const f of needed) {
      if (atHome(f)) { have++; continue }
      const n = shortFood(f.name)
      if (!missing.includes(n)) missing.push(n)
    }
    if (!have || (onlyComplete && missing.length)) continue
    out.push({ r, have, total: needed.length, missing, percent: Math.round((have / needed.length) * 100) })
  }
  return out.sort((a, b) => b.percent - a.percent || a.missing.length - b.missing.length || a.r.name.localeCompare(b.r.name))
}

let homeSaved: ID[] = []

function FindByIngredient() {
  useStore()
  const [home, setHome] = useState<ID[]>(homeSaved)
  const [q, setQ] = useState('')
  const [onlyNow, setOnlyNow] = useState(false)
  useEffect(() => { homeSaved = home }, [home])
  const homeFoods = home.map(id => foodOf(id)).filter((f): f is Food => !!f)
  const word = q.trim()
  const matches = word ? searchList(S.foods.filter(f => !home.includes(f.id)), word, f => f.name, 40) : []
  const results = rankMatches(homeFoods, onlyNow)
  return (
    <div class="screen with-bar">
      <NavBar title="What do I have?" />
      <SearchField value={q} onInput={setQ} placeholder="Search foods you have" />
      {homeFoods.length > 0 && (
        <>
          <div class="section-label hstack">At home<span class="spacer" /><button class="link" style="text-transform:none" onClick={() => setHome([])}>Clear all</button></div>
          <div class="chips wrap" style="margin-bottom:12px">{homeFoods.map(f => (
            <button class="pill on" onClick={() => setHome(home.filter(x => x !== f.id))}>{shortFood(f.name)}<Icon name="x" size={13} /></button>
          ))}</div>
        </>
      )}
      {word ? (
        <>
          <div class="section-label">Tap what you have</div>
          <div class="list">
            {matches.map(f => <button class="row" onClick={() => { setHome([...home, f.id]); setQ('') }}><span class="grow">{f.name}</span><Icon name="plus" size={18} class="olive" /></button>)}
            {!matches.length && <div class="row sub">No food called “{word}”.</div>}
          </div>
        </>
      ) : homeFoods.length === 0 ? (
        <div class="empty"><Icon name="search" size={36} class="faint" /><p style="margin-top:10px"><b>What is in your kitchen?</b><br />Search for the foods you have and tap them. Recipes you can make show up here.</p></div>
      ) : (
        <>
          <div class="list"><div class="formrow"><label>Only recipes I can make now</label><Toggle on={onlyNow} onChange={setOnlyNow} /></div></div>
          <div class="section-label">{results.length} recipe{results.length === 1 ? '' : 's'}</div>
          <div class="list">
            {results.slice(0, 200).map(m => (
              <button class="row" onClick={() => push(() => <RecipeDetail id={m.r.id} />)}>
                <div class="grow">
                  <div>{m.r.name}</div>
                  <div class={'caption' + (m.missing.length ? '' : ' olive')}>{m.missing.length ? 'Missing: ' + m.missing.join(', ') : 'You have everything'}</div>
                </div>
                <span class="sub">{m.percent}%</span>
              </button>
            ))}
            {!results.length && <div class="row sub">{onlyNow ? 'Nothing you can make yet. Add more foods or switch the toggle off.' : 'No recipe uses these foods yet.'}</div>}
          </div>
        </>
      )}
    </div>
  )
}

export { padded }
