// The food diary: one day's meals, macros against the target, water and "what to eat now".
import { useState } from 'preact/hooks'
import { S, Food, Recipe, FoodEntry, update, useStore, newId, foodOf, recipeOf } from '../model'
import { Macros, meals, entriesOn, entryMacros, total, foodMacros, describe, perServing, scale, waterOn, hasTag, LIMIT_AMOUNT } from '../nutrition'
import { startOfDay, addDays, sameDay, weekStart, dayMonth, dayMonthYear, weekdayLong, trim, whole, DAY, toDateInput, fromDateInput, now } from '../util'
import { Icon, Card, Bar, actionSheet, promptDialog, toast, openSheet, SheetHead, SheetBody, Seg, Stepper } from '../ui'
import { currentTargets, Targets } from '../stats'
import { openBulkGoal } from '../coach'
import { openFoodPicker, openAmount, macroLine, MACRO_COLORS } from './picker'

/** When you log on another day, the entry gets noon of that day. */
export const stampFor = (day: number) => (sameDay(day, now()) ? now() : startOfDay(day) + 12 * 3_600_000)

export function addEntry(day: number, meal: number, name: string, amount: number, m: Macros, food: Food | null, isRecipe = false) {
  const e: FoodEntry = { id: newId(), date: stampFor(day), meal, name, amount, isRecipe, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, food: food?.id ?? null }
  update(s => { s.entries.push(e) })
}
export function logFood(day: number, meal: number) {
  openFoodPicker({
    title: meals[meal].title,
    onPick: (f, g) => addEntry(day, meal, f.name, g, foodMacros(f, g), f),
    onQuick: (name, m) => addEntry(day, meal, name, 1, m, null),
    onMix: r => addEntry(day, meal, r.name, 1, perServing(r), null, true),
  })
}
const canEdit = (e: FoodEntry) => e.isRecipe || e.food != null || e.amount === 1

function entryDetail(e: FoodEntry): string {
  let amount: string
  const f = foodOf(e.food)
  if (e.isRecipe) amount = e.amount === 1 ? '1 serving' : `${trim(e.amount)} servings`
  else if (!f) amount = canEdit(e) ? 'quick add' : `${trim(e.amount)} g`
  else amount = describe(f, e.amount)
  return `${amount} · P ${whole(e.protein)} · C ${whole(e.carbs)} · F ${whole(e.fat)}`
}

function editEntry(e: FoodEntry) {
  const f = foodOf(e.food)
  if (f && !e.isRecipe) {
    openAmount(f, e.amount, 'Save', g => {
      const m = foodMacros(f, g)
      update(() => { e.amount = g; e.kcal = m.kcal; e.protein = m.protein; e.carbs = m.carbs; e.fat = m.fat })
    })
  } else if (canEdit(e)) {
    openSheet(close => <ServingsSheet e={e} close={close} />)
  }
}
function ServingsSheet({ e, close }: { e: FoodEntry; close: () => void }) {
  const [servings, setServings] = useState(e.amount)
  const k = e.amount > 0 ? servings / e.amount : 1
  return (
    <>
      <SheetHead title={e.name} left={<button class="navbtn" onClick={close}>Close</button>} />
      <SheetBody>
        <div class="hstack" style="justify-content:space-between;margin:8px 0 12px">
          <span>{trim(servings)} serving{servings === 1 ? '' : 's'}</span>
          <Stepper value={servings} min={0.5} max={20} step={0.5} onChange={setServings} format={trim} />
        </div>
        <p class="sub small" style="margin-bottom:18px">{macroLine(scale(entryMacros(e), k))}</p>
        <button class="btn" onClick={() => {
          const m = scale(entryMacros(e), k)
          update(() => { e.amount = servings; e.kcal = m.kcal; e.protein = m.protein; e.carbs = m.carbs; e.fat = m.fat })
          close()
        }}>Save</button>
      </SheetBody>
    </>
  )
}

function entryMenu(e: FoodEntry) {
  actionSheet({
    title: e.name,
    actions: [
      ...(canEdit(e) ? [{ label: 'Change amount', run: () => editEntry(e) }] : []),
      ...meals.filter(m => m.id !== e.meal).map(m => ({ label: `Move to ${m.title}`, run: () => update(() => { e.meal = m.id }) })),
      { label: 'Delete', danger: true, run: () => update(s => { s.entries = s.entries.filter(x => x !== e) }) },
    ],
  })
}

function copyYesterday(day: number) {
  if (entriesOn(day).length) return
  const prev = entriesOn(addDays(day, -1))
  update(s => {
    for (const e of prev) s.entries.push({ ...e, id: newId(), date: Math.min(e.date + DAY, stampFor(day)) })
  })
  toast(`Copied ${prev.length} item${prev.length === 1 ? '' : 's'}`)
}

// MARK: Diary

export function Diary({ day, setDay }: { day: number; setDay: (d: number) => void }) {
  useStore()
  const today = startOfDay(now())
  const isToday = day === today
  const targets = currentTargets()
  const entries = entriesOn(day)
  const eaten = total(entries.map(entryMacros))
  const left = targets.kcal - eaten.kcal
  const title = isToday ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : `${weekdayLong(day)} ${dayMonth(day)}`
  const sub = day === addDays(today, -1) ? dayMonthYear(day) : !isToday && new Date(day).getFullYear() !== new Date().getFullYear() ? String(new Date(day).getFullYear()) : ''
  const move = (n: number) => setDay(Math.min(addDays(day, n), today))
  return (
    <>
      <div class="daybar">
        <button class="iconbtn" aria-label="Previous day" onClick={() => move(-1)}><Icon name="chevronLeft" size={22} /></button>
        <label class="d" style="position:relative">
          <span class="hstack" style="justify-content:center;gap:5px">{title}<Icon name="calendar" size={14} class="sub" /></span>
          {sub && <div class="caption">{sub}</div>}
          <input type="date" max={toDateInput(today)} value={toDateInput(day)} aria-label="Jump to a date"
            style="position:absolute;inset:0;opacity:0;width:100%"
            onChange={e => { const v = (e.target as HTMLInputElement).value; if (v) setDay(Math.min(startOfDay(fromDateInput(v)), today)) }} />
        </label>
        <button class="iconbtn" aria-label="Next day" disabled={isToday} style={isToday ? 'opacity:.3' : ''} onClick={() => move(1)}><Icon name="chevronRight" size={22} /></button>
      </div>
      <WeekStrip day={day} setDay={setDay} target={targets.kcal} />
      <Card>
        <div class="hstack" style="align-items:baseline">
          <span style="font-family:var(--round);font-size:30px">{whole(eaten.kcal)}</span>
          <span class="sub">of {whole(targets.kcal)} kcal</span>
          <span class="spacer" />
          <button class="iconbtn" aria-label="Daily targets" onClick={openBulkGoal}><Icon name="target" /></button>
        </div>
        <div style="margin:8px 0 6px"><Bar value={eaten.kcal / Math.max(targets.kcal, 1)} color={left < 0 ? 'var(--gold)' : 'var(--olive)'} /></div>
        <div class="small" style="margin-bottom:12px">{left >= 0 ? `${whole(left)} kcal to go` : `${whole(-left)} kcal over`}</div>
        <MacroBars eaten={eaten} targets={targets} />
        {entries.length === 0 && entriesOn(addDays(day, -1)).length > 0 && (
          <button class="link small" style="margin-top:12px;display:flex;gap:6px;align-items:center" onClick={() => copyYesterday(day)}><Icon name="copy" size={15} />Copy yesterday's meals</button>
        )}
      </Card>
      {meals.map(meal => {
        const items = entries.filter(e => e.meal === meal.id)
        return (
          <>
            <div class="section-label hstack" style="gap:6px">
              <Icon name={meal.icon} size={15} />{meal.title}<span class="spacer" />
              {items.length > 0 && <span style="text-transform:none">{whole(total(items.map(entryMacros)).kcal)} kcal</span>}
            </div>
            <div class="list">
              {items.map(e => (
                <button class="row" onClick={() => (canEdit(e) ? editEntry(e) : entryMenu(e))}>
                  <div class="grow"><div class="ellipsis">{e.name}</div><div class="caption">{entryDetail(e)}</div></div>
                  <span class="food-row-kcal">{whole(e.kcal)}</span>
                  <span class="iconbtn" role="button" aria-label="More" onClick={ev => { ev.stopPropagation(); entryMenu(e) }}><Icon name="more" size={18} /></span>
                </button>
              ))}
              <button class="row olive" onClick={() => logFood(day, meal.id)}><Icon name="plus" size={18} />Add food</button>
            </div>
          </>
        )
      })}
      {isToday && <WhatToEatCard left={{ kcal: left, protein: targets.protein - eaten.protein, carbs: 0, fat: 0 }} />}
      <WaterCard day={day} />
      {!isToday && <button class="btn secondary" onClick={() => setDay(today)}><Icon name="rotate" size={18} />Back to today</button>}
    </>
  )
}

export function MacroBars({ eaten, targets }: { eaten: Macros; targets: Targets }) {
  const bar = (title: string, v: number, t: number, color: string) => (
    <div>
      <div class="hstack caption" style="margin-bottom:4px"><span style="color:var(--text)">{title}</span><span class="spacer" /><span>{whole(v)} / {whole(t)} g</span></div>
      <Bar value={v / Math.max(t, 1)} color={color} />
    </div>
  )
  return (
    <div class="vstack" style="gap:10px">
      {bar('Protein', eaten.protein, targets.protein, MACRO_COLORS.protein)}
      {bar('Carbs', eaten.carbs, targets.carbs, MACRO_COLORS.carbs)}
      {bar('Fat', eaten.fat, targets.fat, MACRO_COLORS.fat)}
    </div>
  )
}

/** Seven days with a small calorie bar each. */
export function WeekStrip({ day, setDay, target, kcalOn, lastDay = now() }: { day: number; setDay: (d: number) => void; target: number; kcalOn?: (d: number) => number; lastDay?: number | null }) {
  const start = weekStart(day)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const kcal = kcalOn ?? ((d: number) => total(entriesOn(d).map(entryMacros)).kcal)
  const today = startOfDay(now())
  return (
    <div class="hstack" style="gap:6px;margin-bottom:14px">
      {days.map(d => {
        const on = d === startOfDay(day)
        const locked = lastDay != null && d > startOfDay(lastDay)
        return (
          <button disabled={locked} onClick={() => setDay(d)} style={{ flex: 1, padding: '6px 0 8px', borderRadius: '12px', textAlign: 'center', position: 'relative',
            background: on ? 'var(--olive)' : 'var(--card)', color: on ? '#fff' : locked ? 'var(--faint)' : 'var(--text)', border: '1px solid var(--line)' }}>
            <div style="font-size:11px;opacity:.7;font-family:-apple-system,system-ui,sans-serif">{'SMTWTFS'[new Date(d).getDay()]}</div>
            <div style="font-family:var(--round);font-size:17px">{new Date(d).getDate()}</div>
            <div style={{ height: '4px', borderRadius: '2px', margin: '4px 8px 0', background: on ? 'rgba(255,255,255,.3)' : 'rgba(62,68,42,.15)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min(1, kcal(d) / Math.max(target, 1)) * 100}%`, background: on ? '#fff' : 'var(--olive)' }} />
            </div>
            {d === today && !on && <div style="position:absolute;left:50%;bottom:-3px;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:var(--gold)" />}
          </button>
        )
      })}
    </div>
  )
}

// MARK: Water

function WaterCard({ day }: { day: number }) {
  const goal = Math.max(S.settings.waterGoal, 1)
  const ml = waterOn(day)
  const a = startOfDay(day), b = addDays(a, 1)
  const todays = S.water.filter(w => w.date >= a && w.date < b).sort((x, y) => x.date - y.date)
  const add = (n: number) => { if (n >= 1 && n <= 5000) update(s => { s.water.push({ id: newId(), date: stampFor(day), ml: Math.round(n) }) }) }
  const frac = Math.min(1, ml / goal)
  return (
    <Card>
      <div class="hstack" style="gap:16px;margin-bottom:12px">
        <div style="position:relative;width:40px;height:62px;border-radius:10px;border:1.5px solid rgba(62,68,42,.25);background:rgba(62,68,42,.06);overflow:hidden;flex-shrink:0;margin-top:6px">
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${frac * 100}%`, background: '#5C94B8', transition: 'height .3s' }} />
        </div>
        <div class="grow">
          <div class="hstack caption" style="gap:4px"><Icon name="droplet" size={14} />Water</div>
          <div style="font-family:var(--round);font-size:26px">{ml} ml</div>
          <button class="caption hstack" style="gap:4px" onClick={async () => {
            const v = await promptDialog({ title: 'Daily water goal', message: 'In millilitres (1000 ml = 1 L).', value: String(goal), numeric: true, ok: 'Set' })
            const n = Math.round(Number(v?.replace(/\D/g, '').slice(0, 6)))
            if (n >= 500 && n <= 10_000) update(s => { s.settings.waterGoal = n })
          }}>of {trim(goal / 1000, 2)} L goal <Icon name="edit" size={12} /></button>
        </div>
      </div>
      <div class="chips" style="margin-bottom:8px">
        <button class="pill" onClick={() => add(250)}>+250 ml</button>
        <button class="pill" onClick={() => add(500)}>+500 ml</button>
        <button class="pill" onClick={() => add(1000)}>+1 L</button>
        <button class="pill" onClick={async () => {
          const v = await promptDialog({ title: 'Add water', message: 'How many millilitres?', numeric: true, ok: 'Add' })
          if (v) add(Number(v.replace(/\D/g, '').slice(0, 6)))
        }}>Other</button>
      </div>
      <button class="caption hstack" style="gap:4px" disabled={!todays.length} onClick={() => update(s => { const last = todays[todays.length - 1]; s.water = s.water.filter(w => w !== last) })}>
        <Icon name="rotate" size={13} />Undo last add
      </button>
    </Card>
  )
}

// MARK: What to eat now

type Filter = 'Any' | 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack'
const filterTags: Record<Filter, string[]> = { Any: [], Breakfast: ['breakfast'], Lunch: ['lunch'], Dinner: ['dinner'], Snack: ['snack', 'shake', 'dessert'] }
const filterMeal = (f: Filter): number | null => ({ Any: null, Breakfast: 0, Lunch: 1, Dinner: 2, Snack: 3 } as const)[f]
const mealNowEat = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3 }
const DONE_BELOW = 150
interface Idea { id: string; name: string; detail: string; m: Macros; recipe?: Recipe; food?: Food; grams?: number }

function suggest(left: Macros, filter: Filter): Idea[] {
  if (left.kcal < DONE_BELOW) return []
  const all: Idea[] = []
  const mealTags = ['breakfast', 'lunch', 'dinner', 'snack', 'shake', 'dessert']
  for (const r of S.recipes) {
    const tags = mealTags.filter(t => hasTag(r, t))
    if (filter !== 'Any' && tags.length && !tags.some(t => filterTags[filter].includes(t))) continue
    all.push({ id: 'r-' + r.name, name: r.name, detail: '1 serving', m: perServing(r), recipe: r })
  }
  if (filter === 'Any' || filter === 'Snack') {
    for (const f of S.foods) if (f.portionName && f.portionGrams > 0)
      all.push({ id: 'f-' + f.name, name: f.name, detail: describe(f, f.portionGrams), m: foodMacros(f, f.portionGrams), food: f, grams: f.portionGrams })
  }
  const score = (s: Idea) => left.protein >= 5
    ? Math.abs(left.protein - s.m.protein) / left.protein + (0.05 * (left.kcal - s.m.kcal)) / left.kcal
    : (left.kcal - s.m.kcal) / left.kcal
  const seen = new Set<string>()
  return all.filter(s => s.m.kcal >= 40 && s.m.kcal <= left.kcal && isFinite(s.m.kcal))
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
    .filter(s => (seen.has(s.name) ? false : (seen.add(s.name), true)))
    .slice(0, 5)
}

function WhatToEatCard({ left }: { left: Macros }) {
  const sub = left.kcal < 0 ? "Over today's target" : left.kcal < DONE_BELOW ? 'You are done for today' : `${whole(left.kcal)} kcal and ${whole(Math.max(0, left.protein))} g protein left`
  return (
    <Card onClick={() => openSheet(close => <WhatToEatSheet close={close} />, { full: true })}>
      <div class="hstack" style="gap:12px">
        <Icon name="sparkles" class="olive" />
        <div class="grow"><div>What to eat now</div><div class="caption">{sub}</div></div>
        <Icon name="chevronRight" size={18} class="chev faint" />
      </div>
    </Card>
  )
}

function WhatToEatSheet({ close }: { close: () => void }) {
  useStore()
  const [filter, setFilter] = useState<Filter>('Any')
  const [added, setAdded] = useState('')
  const t = currentTargets()
  const eaten = total(entriesOn(now()).map(entryMacros))
  const left: Macros = { kcal: t.kcal - eaten.kcal, protein: t.protein - eaten.protein, carbs: 0, fat: 0 }
  const ideas = suggest(left, filter)
  const add = (s: Idea) => {
    const meal = filterMeal(filter) ?? mealNowEat()
    if (s.recipe) addEntry(now(), meal, s.name, 1, s.m, null, true)
    else if (s.food) { update(() => { s.food!.lastUsed = now() }); addEntry(now(), meal, s.name, s.grams!, s.m, s.food) }
    setAdded(s.name)
  }
  return (
    <>
      <SheetHead title="What to eat now" left={<button class="navbtn" onClick={close}>Close</button>} />
      <SheetBody>
        <Seg options={['Any', 'Breakfast', 'Lunch', 'Dinner', 'Snack'] as Filter[]} value={filter} onChange={setFilter} />
        <p class="sub small" style="margin:0 4px 10px">{left.kcal < 0 ? `${whole(-left.kcal)} kcal over today's target` : `Left today: ${whole(left.kcal)} kcal, ${whole(Math.max(0, left.protein))} g protein`}</p>
        {added && <p class="small olive hstack" style="gap:6px;margin:0 4px 10px"><Icon name="check" size={16} />Added {added}</p>}
        {left.kcal < DONE_BELOW ? (
          <div class="card">{left.kcal < 0 ? 'You are a little over today\'s target. That is fine, one day does not matter. Water is a good choice now.' : 'You are done for today. Nice work.'}</div>
        ) : ideas.length === 0 ? (
          <div class="card">Nothing fits what is left for this meal. Try another meal.</div>
        ) : (
          <>
            <div class="section-label">Fits what is left</div>
            <div class="list">{ideas.map(s => (
              <div class="row">
                <div class="grow"><div>{s.name}</div><div class="caption">{s.detail} · {macroLine(s.m)}</div></div>
                <button class="pill" onClick={() => add(s)}>Add</button>
              </div>
            ))}</div>
          </>
        )}
      </SheetBody>
    </>
  )
}

export { recipeOf, LIMIT_AMOUNT }
