// Foods page (your food list, stars, your own foods) and the Mixer for smoothies and bowls.
import { useRef, useState } from 'preact/hooks'
import { S, Food, Recipe, update, useStore, newId, foodOf } from '../model'
import { Macros, foodMacros, total, scale, unitLabel, meals, recipeTags, FINELI_CREDIT, LIMIT_AMOUNT } from '../nutrition'
import { searchList } from '../search'
import { clearDeadLinks } from '../seed'
import { trim, whole, by, now } from '../util'
import { Icon, SearchField, SheetBody, Seg, Stepper, actionSheet, confirmDialog, toast } from '../ui'
import { openStack, SheetNav, StackHead } from './stack'
import { FoodRow, MixRow, openCustomFood, openFoodPicker, AmountPage, macroLine, MACRO_COLORS } from './picker'
import { addEntry } from './diary'

const KEPT = 'Meals you already logged keep their numbers.'

export function FoodsPage() {
  useStore()
  const [q, setQ] = useState('')
  const word = q.trim()
  const foods = [...S.foods].sort((a, b) => a.name.localeCompare(b.name))
  const shown = word ? searchList(foods, word, f => f.name) : foods
  const mixes = S.recipes.filter(r => r.isMix).sort(by(r => r.name))
  const foodMenu = (f: Food) => actionSheet({
    title: f.name,
    actions: [
      { label: f.isFavorite ? 'Unstar' : 'Star', run: () => update(() => { f.isFavorite = !f.isFavorite }) },
      ...(f.isCustom ? [
        { label: 'Edit', run: () => openCustomFood(f) },
        { label: `Delete ${f.name}`, danger: true, run: async () => {
          if (await confirmDialog({ title: 'Delete this food?', message: KEPT, ok: 'Delete', danger: true }))
            update(s => { s.foods = s.foods.filter(x => x !== f); clearDeadLinks() })
        } },
      ] : []),
    ],
  })
  const mixMenu = (r: Recipe) => actionSheet({
    title: r.name,
    actions: [
      { label: 'Edit', run: () => openMixer(r) },
      { label: 'Copy', run: () => openMixer(r, true) },
      { label: `Delete ${r.name}`, danger: true, run: () => deleteMix(r) },
    ],
  })
  return (
    <>
      <div class="hstack" style="gap:8px">
        <div class="grow"><SearchField value={q} onInput={setQ} placeholder="Search foods" /></div>
        <button class="iconbtn filled" aria-label="New food" style="margin-bottom:12px" onClick={() => openCustomFood()}><Icon name="plus" /></button>
      </div>
      {!word && (
        <>
          <div class="list">
            <button class="row" onClick={() => openMixer()}>
              <Icon name="blender" size={20} class="olive" />
              <div class="grow">Mixer: put ingredients together into a smoothie</div>
              <Icon name="chevronRight" size={18} class="chev" />
            </button>
          </div>
          {mixes.length > 0 && (
            <>
              <div class="section-label">My mixes</div>
              <div class="list">{mixes.map(r => <MixRow r={r} icon="more" onClick={() => mixMenu(r)} />)}</div>
            </>
          )}
          <div class="section-label">All foods</div>
        </>
      )}
      {shown.length === 0
        ? <div class="empty">No food called “{word}”.</div>
        : <div class="list">{shown.map(f => (
          <FoodRow food={f} onClick={() => (f.isCustom ? openCustomFood(f) : foodMenu(f))}
            right={<span class="iconbtn" role="button" aria-label="More" onClick={e => { e.stopPropagation(); foodMenu(f) }}><Icon name="more" size={18} /></span>} />
        ))}</div>}
      <p class="caption" style="margin:4px 4px 0">Tap your own foods to edit them. {FINELI_CREDIT}</p>
    </>
  )
}

async function deleteMix(r: Recipe, after?: () => void) {
  if (!(await confirmDialog({ title: 'Delete this mix?', message: KEPT, ok: `Delete ${r.name}`, danger: true }))) return
  after?.()
  update(s => { s.recipes = s.recipes.filter(x => x !== r); clearDeadLinks() })
}

// MARK: Mixer

interface Item { key: number; food: Food; grams: number; x: number; y: number }
const palette = ['#3E442A', '#B08D3C', '#5C94B8', '#9E8F66', 'rgba(62,68,42,.7)', 'rgba(176,141,60,.75)']
const diameter = (g: number) => Math.min(Math.max(Math.sqrt(Math.max(g, 0)) * 7, 56), 132)
const spot = (n: number) => {
  const angle = n * 2.4 + 0.6, radius = n === 0 ? 0 : 0.16 + 0.05 * Math.min(n, 5)
  return { x: 0.5 + radius * Math.cos(angle), y: 0.5 + radius * 1.2 * Math.sin(angle) }
}
const shortName = (name: string) => (name.split(',')[0] || name).split(' ').filter(Boolean).slice(0, 2).join(' ')
const mealForNow = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3 }

export function openMixer(recipe?: Recipe, copy = false) {
  openStack(nav => <MixerPage nav={nav} recipe={recipe} copy={copy} />)
}

function MixerPage({ nav, recipe, copy }: { nav: SheetNav; recipe?: Recipe; copy: boolean }) {
  const editing = recipe && !copy ? recipe : undefined
  const keyRef = useRef(0)
  const [lost] = useState(() => recipe ? recipe.ingredients.filter(i => !foodOf(i.food)).length : 0)
  const [items, setItems] = useState<Item[]>(() => {
    if (!recipe) return []
    return [...recipe.ingredients].sort((a, b) => a.order - b.order).flatMap((i, n) => {
      const f = foodOf(i.food)
      return f ? [{ key: ++keyRef.current, food: f, grams: i.grams, ...spot(n) }] : []
    })
  })
  const [name, setName] = useState(recipe ? (copy ? recipe.name + ' (copy)' : recipe.name) : '')
  const [servings, setServings] = useState(Math.max(recipe?.servings ?? 1, 1))
  const [meal, setMeal] = useState(mealForNow())
  const [merging, setMerging] = useState(false)
  const [merged, setMerged] = useState(false)
  const saving = useRef(false)
  const canvas = useRef<HTMLDivElement>(null)
  const drag = useRef<{ key: number; dx: number; dy: number; sx: number; sy: number } | null>(null)
  const moved = useRef(false)

  const sum: Macros = total(items.map(i => foodMacros(i.food, i.grams)))
  const grams = items.reduce((t, i) => t + i.grams, 0)
  const per100 = grams > 0 ? scale(sum, 100 / grams) : sum
  const perServing = scale(sum, 1 / Math.max(servings, 1))
  const liquid = grams > 0 ? items.filter(i => i.food.isLiquid).reduce((t, i) => t + i.grams, 0) / grams : 0
  const minItems = editing ? 1 : 2
  const valid = name.trim() !== ''

  const add = (food: Food, g: number) => setItems(list => {
    const old = list.find(i => i.food === food)
    if (old) return list.map(i => (i === old ? { ...i, grams: Math.min(i.grams + g, LIMIT_AMOUNT) } : i))
    return [...list, { key: ++keyRef.current, food, grams: g, ...spot(list.length) }]
  })
  const suggested = () => {
    const words: string[] = []
    for (const i of [...items].sort((a, b) => b.grams - a.grams)) {
      let w = (shortName(i.food.name).split(' ')[0] || i.food.name).toLowerCase()
      if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)
      if (!words.includes(w)) words.push(w)
      if (words.length === 2) break
    }
    const base = words.join('-')
    return base.charAt(0).toUpperCase() + base.slice(1) + ' ' + (liquid >= 0.5 ? 'smoothie' : 'bowl')
  }
  const mix = () => {
    if (items.length < minItems || merging || merged) return
    if (!valid) setName(suggested())
    setMerging(true)
    setTimeout(() => { setMerged(true); setMerging(false) }, 380)
  }
  const save = (log: boolean) => {
    if (!valid || !items.length || saving.current) return
    saving.current = true
    const kind = liquid >= 0.5 ? 'shake' : 'snack'
    const ingredients = items.map((i, n) => ({ order: n, food: i.food.id, grams: i.grams }))
    update(s => {
      let target: Recipe
      if (editing) {
        target = editing
        target.tags = [...recipeTags(editing).filter(t => t !== 'shake' && t !== 'snack'), kind].join(',')
      } else {
        target = { id: newId(), name: '', servings: 1, steps: '', isBuiltIn: false, isFavorite: false, tags: kind, minutes: 0, isMix: true, ingredients: [] }
        s.recipes.push(target)
      }
      target.name = name.trim()
      target.servings = servings
      target.isMix = true
      target.ingredients = ingredients
    })
    if (log) addEntry(now(), meal, name.trim(), 1, perServing, null, true)
    nav.close()
    toast(log ? 'Mix saved and added' : 'Mix saved')
  }

  const pointer = (e: PointerEvent, item: Item) => {
    const box = canvas.current!.getBoundingClientRect()
    drag.current = { key: item.key, dx: e.clientX - (box.left + item.x * box.width), dy: e.clientY - (box.top + item.y * box.height), sx: e.clientX, sy: e.clientY }
    moved.current = false
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const moveTo = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!moved.current && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return
    moved.current = true
    const box = canvas.current!.getBoundingClientRect()
    setItems(list => list.map(i => {
      if (i.key !== d.key) return i
      const r = diameter(i.grams) / 2
      const x = Math.min(Math.max(e.clientX - d.dx - box.left, r), Math.max(box.width - r, r)) / box.width
      const y = Math.min(Math.max(e.clientY - d.dy - box.top, r), Math.max(box.height - r, r)) / box.height
      return { ...i, x, y }
    }))
  }
  const change = (item: Item) => nav.push(n => (
    <AmountPage nav={n} food={item.food} grams={item.grams} button="Save"
      note={<button class="btn danger small" style="margin-bottom:14px" onClick={() => { setItems(l => l.filter(i => i.key !== item.key)); n.pop() }}><Icon name="trash" size={16} />Remove from mix</button>}
      onSave={g => { setItems(l => l.map(i => (i.key === item.key ? { ...i, grams: g } : i))); n.pop() }} />
  ))
  const totals = (
    <div class="card">
      <div class="hstack" style="align-items:baseline">
        <span style="font-family:var(--round);font-size:24px">{whole(sum.kcal)} kcal</span><span class="spacer" /><span class="caption">{trim(grams)} g in all</span>
      </div>
      <div class="stat-grid" style="margin:8px 0">
        {([['Protein', sum.protein, MACRO_COLORS.protein], ['Carbs', sum.carbs, MACRO_COLORS.carbs], ['Fat', sum.fat, MACRO_COLORS.fat]] as const).map(([t, v, c]) => (
          <div class="stat" style={{ borderTop: `3px solid ${c}` }}><div class="v">{whole(v)} g</div><div class="l">{t}</div></div>
        ))}
      </div>
      <div class="caption">Per 100 g: {whole(per100.kcal)} kcal · P {whole(per100.protein)} · C {whole(per100.carbs)} · F {whole(per100.fat)}</div>
    </div>
  )
  const cx = items.length ? items.reduce((t, i) => t + i.x, 0) / items.length : 0.5
  const cy = items.length ? items.reduce((t, i) => t + i.y, 0) / items.length : 0.5
  return (
    <>
      <StackHead nav={nav} title={editing ? 'Edit mix' : 'Mixer'} right={
        merged ? <button class="navbtn" onClick={() => setMerged(false)}>Bubbles</button>
          : editing ? <button class="navbtn" aria-label="Delete mix" onClick={() => deleteMix(editing, nav.close)}><Icon name="trash" /></button> : undefined
      } />
      <SheetBody>
        {!merged ? (
          <>
            <div ref={canvas} class="card" style="position:relative;height:340px;padding:0;overflow:hidden;touch-action:none;margin-bottom:12px">
              {items.length === 0 && <div class="empty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:30px">Tap + to add a banana, a scoop of whey, a glass of milk...</div>}
              {items.map((i, n) => {
                const d = diameter(i.grams)
                const x = merging ? cx : i.x, y = merging ? cy : i.y
                return (
                  <div key={i.key} onPointerDown={e => pointer(e as unknown as PointerEvent, i)} onPointerMove={e => moveTo(e as unknown as PointerEvent)}
                    onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
                    onClick={() => { if (!moved.current) change(i) }}
                    style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: `${d}px`, height: `${d}px`, marginLeft: `${-d / 2}px`, marginTop: `${-d / 2}px`,
                      borderRadius: '50%', background: palette[n % palette.length], color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      textAlign: 'center', border: '2px solid rgba(255,255,255,.35)', transform: merging ? 'scale(.8)' : 'none', transition: merging ? 'all .35s ease-in' : 'none',
                      cursor: 'grab', userSelect: 'none', padding: '4px', lineHeight: 1.15 }}>
                    <span style={{ fontSize: d > 90 ? '15px' : '12px', fontWeight: 500 }}>{shortName(i.food.name)}</span>
                    <span style="font-size:11px;opacity:.9">{trim(i.grams)} {unitLabel(i.food)}</span>
                  </div>
                )
              })}
              <button class="iconbtn filled" aria-label="Add ingredient" style="position:absolute;right:12px;bottom:12px;width:48px;height:48px"
                onClick={() => openFoodPicker({ title: 'Add to mix', onPick: add })}><Icon name="plus" size={24} /></button>
            </div>
            {totals}
            <button class="btn" disabled={items.length < minItems} onClick={mix}>Mix together</button>
            {items.length < 2 && minItems === 2 && <p class="caption center" style="margin-top:8px">Add two or more ingredients, then mix them together. Tap a bubble to change it, drag to move it.</p>}
          </>
        ) : (
          <>
            <div style={{ width: `${Math.min(Math.max(Math.sqrt(grams) * 9, 120), 210)}px`, aspectRatio: '1', borderRadius: '50%', margin: '6px auto 16px', background: 'var(--olive)',
              color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '3px solid rgba(255,255,255,.35)' }}>
              <span style="font-size:26px;font-weight:500">Mix</span><span style="font-size:14px;opacity:.9">{trim(grams)} g</span>
            </div>
            {totals}
            {lost > 0 && <p class="caption red" style="margin-bottom:10px">{lost} ingredient{lost === 1 ? ' was' : 's were'} deleted from your foods and will be left out when you save.</p>}
            <div class="card">
              <input class="field" placeholder="Name your mix" value={name} maxLength={60} onInput={e => setName((e.target as HTMLInputElement).value)} />
              <div class="hstack" style="justify-content:space-between;margin:12px 0 6px">
                <span>Makes {servings} serving{servings === 1 ? '' : 's'}</span>
                <Stepper value={servings} min={1} max={20} onChange={setServings} />
              </div>
              <div class="caption">Per serving: {macroLine(perServing)}</div>
            </div>
            <Seg options={[0, 1, 2, 3]} value={meal} onChange={setMeal} labels={m => meals[m].title} />
            <button class="btn" disabled={!valid} onClick={() => save(false)}>{editing ? 'Save changes' : 'Save mix'}</button>
            <button class="btn secondary" style="margin-top:10px" disabled={!valid} onClick={() => save(true)}>Save and add 1 serving to diary</button>
          </>
        )}
      </SheetBody>
    </>
  )
}
