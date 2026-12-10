// The meal plan: a week of planned meals, copy a day, "ate it" and a shopping list.
import { useRef, useState } from 'preact/hooks'
import { S, Food, Recipe, PlanEntry, update, useStore, newId, foodOf, recipeOf } from '../model'
import { Macros, meals, total, planMacros, planName, planOn, perServing, scale, describe, unitLabel, foodGroups } from '../nutrition'
import { searchList } from '../search'
import { fixed, startOfDay, addDays, weekStart, dayMonth, weekdayLong, trim, whole, now, toDateInput, fromDateInput } from '../util'
import { Icon, Card, Bar, SearchField, SheetBody, SheetHead, Stepper, actionSheet, openSheet, push, toast } from '../ui'
import { currentTargets } from '../stats'
import { openStack, SheetNav, StackHead } from './stack'
import { openFoodPicker, macroLine, MACRO_COLORS } from './picker'
import { WeekStrip, addEntry } from './diary'
import { RecipeDetail } from './recipes'

const g1 = (v: number) => (v === Math.round(v) ? String(whole(v)) : fixed(v, 1))
const noon = (day: number) => startOfDay(day) + 12 * 3_600_000
const isFuture = (t: number) => startOfDay(t) > startOfDay(now())
const isoWeek = (t: number) => {
  const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const w1 = new Date(d.getFullYear(), 0, 4)
  return 1 + Math.round(((d.getTime() - w1.getTime()) / 86_400_000 - 3 + ((w1.getDay() + 6) % 7)) / 7)
}
const inWeek = (start: number) => { const end = addDays(start, 7); return S.plan.filter(p => p.date >= start && p.date < end) }

function detail(p: PlanEntry) {
  const r = recipeOf(p.recipe), f = foodOf(p.food), m = planMacros(p)
  const amount = r ? `${g1(p.servings)} serving${p.servings === 1 ? '' : 's'}` : f ? describe(f, p.grams) : `${whole(p.grams)} g`
  return `${amount} · P ${whole(m.protein)} · C ${whole(m.carbs)} · F ${whole(m.fat)}`
}

function logPlanned(p: PlanEntry) {
  if (p.logged || isFuture(p.date)) return
  const when = startOfDay(p.date) === startOfDay(now()) ? now() : p.date
  const r = recipeOf(p.recipe), f = foodOf(p.food), m = planMacros(p)
  if (r) addEntry(when, p.meal, r.name, p.servings, m, null, true)
  else if (f) addEntry(when, p.meal, f.name, p.grams, m, f)
  else return
  update(() => { p.logged = true })
  toast(`Logged ${planName(p)}`)
}

let state = { week: weekStart(now()), day: startOfDay(now()) }

export function PlanPage() {
  useStore()
  const [, redraw] = useState(0)
  const set = (week: number, day: number) => { state = { week, day }; redraw(x => x + 1) }
  const { week, day } = state
  const targets = currentTargets()
  const today = planOn(day)
  const planned = total(today.map(planMacros))
  const thisWeek = weekStart(now())
  const title = week === thisWeek ? 'This week' : week === addDays(thisWeek, 7) ? 'Next week' : week === addDays(thisWeek, -7) ? 'Last week' : `Week ${isoWeek(week)}`
  const shift = (n: number) => set(addDays(week, 7 * n), addDays(day, 7 * n))
  const entryMenu = (p: PlanEntry) => actionSheet({
    title: planName(p),
    actions: [
      ...(recipeOf(p.recipe) ? [{ label: 'Open recipe', run: () => push(() => <RecipeDetail id={p.recipe!} />) }] : []),
      ...(!p.logged && !isFuture(p.date) ? [{ label: 'Ate it', run: () => logPlanned(p) }] : []),
      { label: 'Delete', danger: true, run: () => update(s => { s.plan = s.plan.filter(x => x !== p) }) },
    ],
  })
  const gap = targets.kcal - planned.kcal
  return (
    <>
      <div class="daybar">
        <button class="iconbtn" aria-label="Previous week" onClick={() => shift(-1)}><Icon name="chevronLeft" size={22} /></button>
        <label class="d" style="position:relative">
          <span class="hstack" style="justify-content:center;gap:5px">{title}<Icon name="calendar" size={14} class="sub" /></span>
          <div class="caption">{dayMonth(week)} – {dayMonth(addDays(week, 6))}</div>
          <input type="date" value={toDateInput(day)} aria-label="Jump to a date" style="position:absolute;inset:0;opacity:0;width:100%"
            onChange={e => { const v = (e.target as HTMLInputElement).value; if (v) { const d = startOfDay(fromDateInput(v)); set(weekStart(d), d) } }} />
        </label>
        <button class="iconbtn" aria-label="Next week" onClick={() => shift(1)}><Icon name="chevronRight" size={22} /></button>
      </div>
      <WeekStrip day={day} setDay={d => set(week, d)} target={targets.kcal} lastDay={null} kcalOn={d => total(planOn(d).map(planMacros)).kcal} />
      <Card>
        <div class="hstack">
          <span class="sub small grow">{weekdayLong(day)} {dayMonth(day)}</span>
          <button class="iconbtn" aria-label="Shopping list" disabled={!inWeek(week).length} style={inWeek(week).length ? '' : 'opacity:.3'}
            onClick={() => openSheet(close => <Shopping week={week} close={close} />, { full: true })}><Icon name="cart" /></button>
          <button class="iconbtn" aria-label="Copy this day" disabled={!today.length} style={today.length ? '' : 'opacity:.3'}
            onClick={() => openSheet(close => <CopyDay source={day} close={close} />, { full: true })}><Icon name="copy" /></button>
        </div>
        <div class="hstack" style="align-items:baseline;gap:6px">
          <span style="font-family:var(--round);font-size:28px">{whole(planned.kcal)}</span><span class="sub">of {whole(targets.kcal)} kcal planned</span>
        </div>
        <div style="margin:8px 0 10px"><Bar value={planned.kcal / Math.max(targets.kcal, 1)} color="var(--olive)" /></div>
        <div class="stat-grid">
          {([['Protein', planned.protein, targets.protein, MACRO_COLORS.protein], ['Carbs', planned.carbs, targets.carbs, MACRO_COLORS.carbs], ['Fat', planned.fat, targets.fat, MACRO_COLORS.fat]] as const).map(([t, v, goal, c]) => (
            <div class="stat" style={{ borderTop: `3px solid ${c}` }}><div class="v">{whole(v)} g</div><div class="l">{t} / {whole(goal)}</div></div>
          ))}
        </div>
        {today.length > 0 && <div class="small" style="margin-top:10px">{Math.abs(gap) < 100 ? 'Right on target.' : gap > 0 ? `${whole(gap)} kcal still to plan.` : `${whole(-gap)} kcal over the target.`}</div>}
      </Card>
      {meals.map(meal => {
        const items = today.filter(p => p.meal === meal.id)
        return (
          <>
            <div class="section-label hstack" style="gap:6px">
              <Icon name={meal.icon} size={15} />{meal.title}<span class="spacer" />
              {items.length > 0 && <span style="text-transform:none">{whole(total(items.map(planMacros)).kcal)} kcal</span>}
            </div>
            <div class="list">
              {items.map(p => (
                <button class="row" onClick={() => (recipeOf(p.recipe) ? push(() => <RecipeDetail id={p.recipe!} />) : entryMenu(p))}>
                  <div class="grow"><div class="ellipsis">{planName(p)}</div><div class="caption">{detail(p)}</div></div>
                  {p.logged && <Icon name="check" size={18} class="olive" />}
                  <span class="food-row-kcal">{whole(planMacros(p).kcal)}</span>
                  <span class="iconbtn" role="button" aria-label="More" onClick={e => { e.stopPropagation(); entryMenu(p) }}><Icon name="more" size={18} /></span>
                </button>
              ))}
              <div class="row" style="gap:10px">
                <button class="btn secondary small" style="flex:1" onClick={() => openRecipePick(day, meal.id)}><Icon name="chef" size={16} />Recipe</button>
                <button class="btn secondary small" style="flex:1" onClick={() => openFoodPicker({
                  title: 'Plan a food',
                  onPick: (f, g) => update(s => { s.plan.push({ id: newId(), date: noon(day), meal: meal.id, servings: 1, recipe: null, food: f.id, grams: g, logged: false }) }),
                })}><Icon name="carrot" size={16} />Food</button>
              </div>
            </div>
          </>
        )
      })}
      {day !== startOfDay(now()) && <button class="btn secondary" onClick={() => set(weekStart(now()), startOfDay(now()))}><Icon name="rotate" size={18} />Back to today</button>}
    </>
  )
}

// MARK: Pick a recipe

function openRecipePick(day: number, meal: number) {
  openStack(nav => <RecipePick nav={nav} onPick={(r, servings) => {
    update(s => { s.plan.push({ id: newId(), date: noon(day), meal, servings, recipe: r.id, food: null, grams: 0, logged: false }) })
    nav.close()
  }} />)
}

function RecipePick({ nav, onPick }: { nav: SheetNav; onPick: (r: Recipe, servings: number) => void }) {
  useStore()
  const [q, setQ] = useState('')
  const all = [...S.recipes].sort((a, b) => a.name.localeCompare(b.name))
  const shown = q.trim() ? searchList(all, q, r => r.name + ' ' + r.tags + ' ' + r.ingredients.map(i => foodOf(i.food)?.name ?? '').join(' ')) : all
  return (
    <>
      <StackHead nav={nav} title="Plan a recipe" />
      <SheetBody>
        <SearchField value={q} onInput={setQ} placeholder="Search recipes or ingredients" />
        {all.length === 0 ? <div class="empty">No recipes yet.<br />Make one on the Recipes page first.</div>
          : shown.length === 0 ? <div class="empty">No results for “{q.trim()}”.</div>
            : <div class="list">{shown.slice(0, 300).map(r => (
              <button class="row" onClick={() => nav.push(n => <ServingsPick nav={n} r={r} onAdd={s => onPick(r, s)} />)}>
                <div class="grow"><div>{r.name}</div><div class="caption">{macroLine(perServing(r))} per serving{r.minutes > 0 ? ` · ${r.minutes} min` : ''}</div></div>
                <Icon name="chevronRight" size={18} class="chev" />
              </button>
            ))}</div>}
      </SheetBody>
    </>
  )
}

function ServingsPick({ nav, r, onAdd }: { nav: SheetNav; r: Recipe; onAdd: (s: number) => void }) {
  const [servings, setServings] = useState(1)
  return (
    <>
      <StackHead nav={nav} title="" />
      <SheetBody>
        <h2 style="font-size:24px;margin-bottom:16px">{r.name}</h2>
        <div class="hstack" style="justify-content:space-between;margin-bottom:10px">
          <span>{trim(servings)} serving{servings === 1 ? '' : 's'}</span>
          <Stepper value={servings} min={0.5} max={10} step={0.5} onChange={setServings} format={v => trim(v)} />
        </div>
        <p class="sub small" style="margin-bottom:16px">{macroLine(scale(perServing(r), servings))}</p>
        <button class="btn" onClick={() => onAdd(servings)}>Add to plan</button>
      </SheetBody>
    </>
  )
}

// MARK: Copy a day

function CopyDay({ source, close }: { source: number; close: () => void }) {
  const [chosen, setChosen] = useState<number[]>([])
  const done = useRef(false)
  const days = Array.from({ length: 13 }, (_, i) => addDays(source, i + 1))
  const copy = () => {
    if (done.current || !chosen.length) return
    done.current = true
    const items = planOn(source)
    update(s => {
      for (const d of [...chosen].sort((a, b) => a - b))
        for (const e of items) s.plan.push({ id: newId(), date: noon(d), meal: e.meal, servings: e.servings, recipe: e.recipe, food: e.food, grams: e.grams, logged: false })
    })
    close()
    toast(`Copied to ${chosen.length} day${chosen.length === 1 ? '' : 's'}`)
  }
  return (
    <>
      <SheetHead title={`Copy ${weekdayLong(source)} to…`} left={<button class="navbtn" onClick={close}>Cancel</button>}
        right={<button class="navbtn strong" disabled={!chosen.length} onClick={copy}>Copy</button>} />
      <SheetBody>
        <div class="list">{days.map(d => { const on = chosen.includes(d); return (
          <button class="row" onClick={() => setChosen(on ? chosen.filter(x => x !== d) : [...chosen, d])}>
            <span class="grow">{weekdayLong(d)} {dayMonth(d)}</span>
            <Icon name={on ? 'check' : 'circleDots'} class={on ? 'olive' : 'faint'} />
          </button>
        ) })}</div>
        <p class="caption" style="margin:0 4px">The meals are added to whatever is already planned on those days.</p>
      </SheetBody>
    </>
  )
}

// MARK: Shopping list

interface ShopItem { name: string; food: Food; grams: number }
function shoppingItems(week: number): ShopItem[] {
  const by = new Map<string, ShopItem>()
  const add = (f: Food | undefined, g: number) => {
    if (!f || !(g > 0)) return
    const old = by.get(f.name)
    if (old) old.grams += g; else by.set(f.name, { name: f.name, food: f, grams: g })
  }
  for (const e of inWeek(week)) {
    const r = recipeOf(e.recipe)
    if (r) { const k = e.servings / Math.max(r.servings, 1); for (const i of r.ingredients) add(foodOf(i.food), i.grams * k) }
    else add(foodOf(e.food), e.grams)
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name))
}
function shopAmount(i: ShopItem) {
  const f = i.food
  let t = `${whole(i.grams)} ${unitLabel(f)}`
  if (f.portionName && f.portionGrams > 0 && f.portionGrams < 400 && i.grams >= f.portionGrams * 0.75) t += ` (≈ ${whole(i.grams / f.portionGrams)} × ${f.portionName})`
  return t
}

function Shopping({ week, close }: { week: number; close: () => void }) {
  useStore()
  const key = toDateInput(week) + '|'
  const items = shoppingItems(week)
  const groups = [...foodGroups, 'Other'].map(g => [g, items.filter(i => (g === 'Other' ? !foodGroups.includes(i.food.category) : i.food.category === g))] as const).filter(([, rows]) => rows.length)
  const checked = new Set(S.settings.shopChecked.filter(s => s.startsWith(key)).map(s => s.slice(key.length)))
  const toggle = (name: string) => update(s => {
    const id = key + name
    s.settings.shopChecked = s.settings.shopChecked.includes(id) ? s.settings.shopChecked.filter(x => x !== id) : [...s.settings.shopChecked, id].slice(-1000)
  })
  const text = 'Shopping list\n' + groups.flatMap(([, rows]) => rows).map(i => `- ${i.name}: ${shopAmount(i)}`).join('\n')
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text })
      else { await navigator.clipboard.writeText(text); toast('Copied the list') }
    } catch { /* cancelled */ }
  }
  return (
    <>
      <SheetHead title="Shopping list" left={<button class="navbtn" onClick={close}>Done</button>}
        right={items.length ? <button class="navbtn" aria-label="Share" onClick={share}><Icon name="share" /></button> : undefined} />
      <SheetBody>
        {!items.length && <div class="empty"><Icon name="cart" size={36} class="faint" /><p style="margin-top:10px">Nothing planned.<br />Plan some meals and the list fills itself.</p></div>}
        {groups.map(([name, rows]) => (
          <>
            <div class="section-label">{name}</div>
            <div class="list">{rows.map(i => { const on = checked.has(i.name); return (
              <button class="row" onClick={() => toggle(i.name)}>
                <Icon name={on ? 'check' : 'circleDots'} class={on ? 'olive' : 'faint'} />
                <span class="grow" style={{ textDecoration: on ? 'line-through' : 'none', opacity: on ? 0.55 : 1 }}>{i.name}</span>
                <span class="caption">{shopAmount(i)}</span>
              </button>
            ) })}</div>
          </>
        ))}
      </SheetBody>
    </>
  )
}

export type { Macros }
