// Picking a food: search, library groups, Fineli, amount screen, your own foods and quick add.
import { useEffect, useRef, useState } from 'preact/hooks'
import { S, Food, Recipe, update, useStore, newId } from '../model'
import { Macros, foodMacros, namedUnits, unitLabel, pluralUnit, Unit, LIMIT_AMOUNT, LIMIT_NUTRIENT, foodGroups, FINELI_CREDIT, perServing } from '../nutrition'
import { searchList } from '../search'
import { trim, whole, by } from '../util'
import { Icon, SearchField, SheetBody, toast, Toggle } from '../ui'
import { openStack, Page, SheetNav, StackHead } from './stack'
import { loadFineli, searchFineli, fineliReady, fineliPreview, importFineli, FineliFood } from './fineli'
import { OFFSearchPage, AIEstimatePage, choosePhoto, ScannerPage, aiRowNeedsKey } from './aiviews'

export const num = (v: number) => (v === Math.round(v) ? String(whole(v)) : v.toFixed(1))
export const macroLine = (m: Macros) => `${whole(m.kcal)} kcal · P ${whole(m.protein)} · C ${whole(m.carbs)} · F ${whole(m.fat)}`
export const per100 = (f: { kcal: number; protein: number; carbs: number; fat: number; isLiquid: boolean }) =>
  `${whole(f.kcal)} kcal · P ${num(f.protein)} · C ${num(f.carbs)} · F ${num(f.fat)}  per 100 ${f.isLiquid ? 'ml' : 'g'}`
export const MACRO_COLORS = { protein: 'var(--olive)', carbs: 'var(--gold)', fat: '#9E8F66' }

export function FoodRow({ food, onClick, right }: { food: Food; onClick?: () => void; right?: preact.ComponentChildren }) {
  return (
    <button class="row" onClick={onClick}>
      <div class="grow">
        <div class="hstack" style="gap:6px"><span class="ellipsis">{food.name}</span>{food.isFavorite && <Icon name="star" size={13} fill="currentColor" class="gold" />}</div>
        <div class="caption">{per100(food)}</div>
      </div>
      {right ?? <Icon name="chevronRight" size={18} class="chev" />}
    </button>
  )
}
export function MixRow({ r, onClick, icon = 'chevronRight' }: { r: Recipe; onClick: () => void; icon?: string }) {
  const m = perServing(r)
  return (
    <button class="row" onClick={onClick}>
      <Icon name="blender" size={20} class="olive" />
      <div class="grow"><div class="ellipsis">{r.name}</div><div class="caption">{macroLine(m)} per serving</div></div>
      <Icon name={icon} size={18} class="chev" />
    </button>
  )
}

export interface PickerOptions {
  title?: string
  onPick: (food: Food, grams: number) => void
  onQuick?: (name: string, m: Macros) => void
  onMix?: (r: Recipe) => void
}

export function openFoodPicker(o: PickerOptions) {
  openStack(nav => <PickerRoot o={o} nav={nav} />)
}

function PickerRoot({ o, nav }: { o: PickerOptions; nav: SheetNav }) {
  useStore()
  const [q, setQ] = useState('')
  const [, setLoaded] = useState(fineliReady())
  const picked = useRef(false)
  useEffect(() => { loadFineli().then(() => setLoaded(true)).catch(() => {}) }, [])
  const word = q.trim()
  const foods = [...S.foods].sort((a, b) => a.name.localeCompare(b.name))
  const pick = (food: Food, grams: number) => {
    if (picked.current) return
    picked.current = true
    update(() => { food.lastUsed = Date.now() })
    nav.close()
    o.onPick(food, grams)
  }
  const openFood = (f: Food) => nav.push(n => (
    <AmountPage nav={n} food={f} grams={f.portionName ? f.portionGrams : 100} button="Add" star onSave={g => pick(f, g)} />
  ))
  const openFineli = (item: FineliFood) => nav.push(n => (
    <AmountPage nav={n} food={fineliPreview(item)} grams={item.portionGrams > 0 ? item.portionGrams : 100} button="Add"
      onSave={g => pick(importFineli(item), g)} />
  ))
  const allMixes = o.onMix ? S.recipes.filter(r => r.isMix).sort(by(r => r.name)) : []
  const mixes = word ? searchList(allMixes, word, r => r.name) : allMixes
  const matches = word ? searchList(foods, word, f => f.name) : foods
  const have = new Set(S.foods.map(f => f.name))
  const more = word ? searchFineli(word).filter(f => !have.has(f.nameEn) && !have.has(f.nameEn + ' (Fineli)')) : []
  const recent = foods.filter(f => f.lastUsed != null).sort(by(f => f.lastUsed ?? 0, true)).slice(0, 8)
  const favourites = foods.filter(f => f.isFavorite)
  const nothing = word !== '' && !matches.length && !more.length && !mixes.length
  const section = (title: string, items: Food[]) => items.length > 0 && (
    <>
      <div class="section-label">{title}</div>
      <div class="list">{items.map(f => <FoodRow food={f} onClick={() => openFood(f)} />)}</div>
    </>
  )
  const onlineRows = word.length >= 3 && (
    <>
      <div class="list mt">
        <button class="row" onClick={() => nav.push(n => <OFFSearchPage nav={n} query={word} onPick={pick} />)}>
          <Icon name="barcode" size={20} class="olive" />
          <div class="grow">Search “{word}” in Open Food Facts<div class="caption">Packaged products with the numbers from the package.</div></div>
          <Icon name="chevronRight" size={18} class="chev" />
        </button>
        <button class="row" onClick={() => aiRowNeedsKey(() => nav.push(n => <AIEstimatePage nav={n} dish={word} onPick={pick} />))}>
          <Icon name="sparkles" size={20} class="olive" />
          <div class="grow">Estimate “{word}” with AI<div class="caption">Can't find it? An AI can give a typical estimate.</div></div>
          <Icon name="chevronRight" size={18} class="chev" />
        </button>
      </div>
    </>
  )
  return (
    <>
      <StackHead nav={nav} title={o.title ?? 'Add food'} />
      <SheetBody>
        <SearchField value={q} onInput={setQ} placeholder="Search foods" />
        <div class="chips" style="margin-bottom:6px">
          {o.onQuick && <button class="pill" onClick={() => nav.push(n => <QuickAddPage nav={n} onAdd={(name, m) => { nav.close(); o.onQuick!(name, m) }} />)}><Icon name="zap" size={15} />Quick add</button>}
          <button class="pill" onClick={() => choosePhoto(nav, pick)}><Icon name="camera" size={15} />Photo</button>
          <button class="pill" onClick={() => nav.push(n => <ScannerPage nav={n} onPick={pick} />)}><Icon name="barcode" size={15} />Scan</button>
          <button class="pill" onClick={() => openCustomFood()}><Icon name="plus" size={15} />New food</button>
        </div>
        {mixes.length > 0 && (
          <>
            <div class="section-label">My mixes</div>
            <div class="list">{mixes.map(r => <MixRow r={r} icon="plus" onClick={() => {
              if (picked.current) return
              picked.current = true
              nav.close()
              o.onMix!(r)
            }} />)}</div>
            <div class="caption" style="margin:-8px 4px 8px">Tap a mix to add one serving.</div>
          </>
        )}
        {!word ? (
          <>
            {section('Recent', recent)}
            {section('Favourites', favourites)}
            {foodGroups.map(g => section(g, foods.filter(f => f.category === g)))}
            {section('Other', foods.filter(f => !foodGroups.includes(f.category)))}
          </>
        ) : (
          <>
            {section('Results', matches)}
            {more.length > 0 && (
              <>
                <div class="section-label">More foods and dishes</div>
                <div class="list">{more.map(f => (
                  <button class="row" onClick={() => openFineli(f)}>
                    <div class="grow">
                      <div>{f.nameEn}</div>
                      {f.nameFi.toLowerCase() !== f.nameEn.toLowerCase() && <div class="caption">{f.nameFi}</div>}
                      <div class="caption">{per100(f)}</div>
                    </div>
                    <Icon name="chevronRight" size={18} class="chev" />
                  </button>
                ))}</div>
                <div class="caption" style="margin:-8px 4px 8px">{FINELI_CREDIT}</div>
              </>
            )}
            {nothing && <div class="empty">No food called “{word}”.<br />Add it as your own food with New food.</div>}
            {onlineRows}
          </>
        )}
      </SheetBody>
    </>
  )
}

// MARK: Amount

export function AmountPage({ nav, food, grams: start, button, onSave, star, nameEdit, note }: {
  nav: SheetNav; food: Food; grams: number; button: string; onSave: (grams: number, name: string) => void
  star?: boolean; nameEdit?: string; note?: preact.ComponentChildren
}) {
  useStore()
  const units = namedUnits(food)
  const base = unitLabel(food)
  const first = units[0]
  const startUnit = first && start / first.grams >= 0.5 && Math.abs((start / first.grams) * 2 - Math.round((start / first.grams) * 2)) < 0.03 ? first : null
  const [grams, setGrams] = useState(start)
  const [unit, setUnit] = useState<Unit | null>(startUnit)
  const [name, setName] = useState(nameEdit ?? '')
  const perUnit = unit?.grams ?? 1
  const count = grams / perUnit
  const shownText = (g: number, u: Unit | null) => (u ? trim(g / u.grams) : num(g))
  const [text, setText] = useState(shownText(start, startUnit))
  const topFor = (g: number, u: Unit | null) => (u ? Math.max(10, Math.ceil((g / u.grams) * 1.5)) : Math.max(food.isLiquid ? 1000 : 500, Math.ceil((g * 1.5) / 100) * 100))
  const [top, setTop] = useState(topFor(start, startUnit))
  const saved = useRef(false)
  const m = foodMacros(food, grams)

  const setCount = (c: number, u = unit, keepTop = true) => {
    const g = Math.round(c * (u?.grams ?? 1) * 1000) / 1000
    setGrams(g)
    setText(shownText(g, u))
    if (!keepTop || c > top) setTop(topFor(g, u))
  }
  const select = (u: Unit | null) => {
    setUnit(u)
    const g = u ? u.grams : grams
    setGrams(g)
    setText(shownText(g, u))
    setTop(topFor(g, u))
  }
  const stepSize = unit ? (unit.grams >= 80 ? 0.5 : 1) : food.isLiquid ? 50 : grams < 50 ? 5 : 10
  const step = (dir: number) => {
    const s = stepSize
    const target = dir > 0 ? Math.floor(count / s + 1.0001) * s : Math.ceil(count / s - 1.0001) * s
    setCount(Math.max(0, target))
  }
  const quick = unit ? (unit.grams >= 30 ? [0.5, 1, 2, 3, 4] : [1, 2, 3, 4, 6]) : food.isLiquid ? [100, 200, 250, 330, 500] : [50, 100, 150, 200, 300]
  const sliderStep = unit ? (top > 10 ? 1 : 0.5) : food.isLiquid ? 10 : 5
  const save = () => {
    if (saved.current || grams <= 0) return
    saved.current = true
    onSave(grams, name)
  }
  const pill = (title: string, g: number, color: string) => (
    <div class="stat" style={{ borderTop: `3px solid ${color}` }}><div class="v">{num(Math.round(g))} g</div><div class="l">{title}</div></div>
  )
  return (
    <>
      <StackHead nav={nav} title="" right={star && food.id > 0 ? (
        <button class="navbtn" aria-label={food.isFavorite ? 'Unstar' : 'Star'} onClick={() => update(() => { food.isFavorite = !food.isFavorite })}>
          <Icon name="star" fill={food.isFavorite ? 'currentColor' : 'none'} class={food.isFavorite ? 'gold' : ''} />
        </button>
      ) : undefined} />
      <SheetBody>
        {note}
        {nameEdit != null
          ? <div class="hstack" style="margin-bottom:14px"><input class="field" value={name} maxLength={60} onInput={e => setName((e.target as HTMLInputElement).value)} placeholder="Food name" /><Icon name="edit" class="faint" /></div>
          : <h2 style="font-size:24px;margin-bottom:14px">{food.name}</h2>}
        {units.length > 0 && (
          <div class="chips" style="margin-bottom:12px">
            <button class={'pill' + (unit == null ? ' on' : ' plain')} onClick={() => select(null)}>{base}</button>
            {units.map(u => <button class={'pill' + (unit?.name === u.name ? ' on' : ' plain')} onClick={() => select(u)}>{u.name} · {trim(u.grams)} {base}</button>)}
          </div>
        )}
        <div class="caption">Amount</div>
        <div class="hstack" style="margin:6px 0 2px">
          <button class="iconbtn filled" style="width:46px;height:46px" aria-label="Less" onClick={() => step(-1)}><Icon name="minus" size={22} /></button>
          <input class="field" inputMode="decimal" style="text-align:center;font-family:var(--round);font-size:26px;flex:1" value={text}
            onFocus={e => (e.target as HTMLInputElement).select()}
            onInput={e => {
              const t = (e.target as HTMLInputElement).value
              setText(t)
              const v = Number(t.replace(',', '.'))
              if (t.trim() === '') setGrams(0)
              else if (isFinite(v)) {
                const most = LIMIT_AMOUNT / perUnit
                if (v > most) { setText(trim(most)); setGrams(most * perUnit) } else setGrams(Math.max(0, v) * perUnit)
              }
            }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          <button class="iconbtn filled" style="width:46px;height:46px" aria-label="More" onClick={() => step(1)}><Icon name="plus" size={22} /></button>
        </div>
        <div class="center sub">{unit ? pluralUnit(unit.name, count) : base}</div>
        {unit && <div class="center caption">= {trim(grams)} {base}</div>}
        <input type="range" min={0} max={top} step={sliderStep} value={Math.min(count, top)} style="width:100%;margin:12px 0;accent-color:var(--olive)"
          onInput={e => { const c = Number((e.target as HTMLInputElement).value); const g = Math.round(c * perUnit * 1000) / 1000; setGrams(g); setText(shownText(g, unit)) }} />
        <div class="chips" style="margin-bottom:18px">
          {quick.map(v => <button class={'pill' + (Math.abs(count - v) < 0.001 ? ' on' : ' plain')} onClick={() => setCount(v)}>{unit ? trim(v) : `${whole(v)} ${base}`}</button>)}
        </div>
        <div style="font-family:var(--round);font-size:30px;margin-bottom:10px">{whole(m.kcal)} kcal</div>
        <div class="stat-grid" style="margin-bottom:20px">
          {pill('Protein', m.protein, MACRO_COLORS.protein)}{pill('Carbs', m.carbs, MACRO_COLORS.carbs)}{pill('Fat', m.fat, MACRO_COLORS.fat)}
        </div>
        <button class="btn" disabled={grams <= 0} onClick={save}>{button}</button>
      </SheetBody>
    </>
  )
}

/** The amount screen on its own sheet (editing a logged food). */
export function openAmount(food: Food, grams: number, button: string, onSave: (grams: number) => void) {
  openStack(nav => <AmountPage nav={nav} food={food} grams={grams} button={button} onSave={g => { nav.close(); onSave(g) }} />)
}

// MARK: Quick add

function QuickAddPage({ nav, onAdd }: { nav: SheetNav; onAdd: (name: string, m: Macros) => void }) {
  const [name, setName] = useState('')
  const [kcal, setKcal] = useState('')
  const [protein, setProtein] = useState('')
  const value = (s: string) => { const v = Number(s.replace(',', '.')); return isFinite(v) ? Math.min(Math.max(0, v), LIMIT_NUTRIENT) : 0 }
  const ok = value(kcal) > 0
  const add = () => { if (ok) onAdd(name.trim() || 'Quick add', { kcal: value(kcal), protein: value(protein), carbs: 0, fat: 0 }) }
  return (
    <>
      <StackHead nav={nav} title="Quick add" right={<button class="navbtn strong" disabled={!ok} onClick={add}>Add</button>} />
      <SheetBody>
        <div class="list">
          <div class="formrow"><input class="wide" style="width:100%" placeholder="What was it? (optional)" value={name} onInput={e => setName((e.target as HTMLInputElement).value)} /></div>
          <div class="formrow"><label>Calories (kcal)</label><input inputMode="decimal" placeholder="0" value={kcal} onInput={e => setKcal((e.target as HTMLInputElement).value)} /></div>
          <div class="formrow"><label>Protein (g)</label><input inputMode="decimal" placeholder="0" value={protein} onInput={e => setProtein((e.target as HTMLInputElement).value)} /></div>
        </div>
        <p class="caption" style="margin:0 4px">Use this when you only know the calories, like a restaurant meal.</p>
      </SheetBody>
    </>
  )
}

// MARK: Your own food

export function openCustomFood(editing?: Food, onSaved?: (f: Food) => void) {
  openStack(nav => <CustomFoodPage nav={nav} editing={editing} onSaved={onSaved} />)
}

function CustomFoodPage({ nav, editing, onSaved }: { nav: SheetNav; editing?: Food; onSaved?: (f: Food) => void }) {
  const t = (v: number) => trim(v)
  const [name, setName] = useState(editing?.name ?? '')
  const [drink, setDrink] = useState(editing?.isLiquid ?? false)
  const [kcal, setKcal] = useState(editing ? t(editing.kcal) : '')
  const [protein, setProtein] = useState(editing ? t(editing.protein) : '')
  const [carbs, setCarbs] = useState(editing ? t(editing.carbs) : '')
  const [fat, setFat] = useState(editing ? t(editing.fat) : '')
  const [portionName, setPortionName] = useState(editing?.portionName ?? '')
  const [portionGrams, setPortionGrams] = useState(editing && editing.portionName ? t(editing.portionGrams) : '')
  const parsed = (s: string) => { if (s.trim() === '') return null; const v = Number(s.replace(',', '.')); return isFinite(v) ? Math.max(0, v) : null }
  const value = (s: string) => parsed(s) ?? 0
  const clean = name.trim()
  const duplicate = S.foods.some(f => f.name.toLowerCase() === clean.toLowerCase() && f !== editing)
  const valid = clean !== '' && parsed(kcal) != null && !duplicate
  const unit = drink ? 'ml' : 'g'
  const save = () => {
    if (!valid) return
    const pg = value(portionGrams), hasPortion = pg > 0 && portionName.trim() !== ''
    const fields = {
      name: clean, kcal: Math.min(value(kcal), LIMIT_NUTRIENT), protein: Math.min(value(protein), LIMIT_NUTRIENT),
      carbs: Math.min(value(carbs), LIMIT_NUTRIENT), fat: Math.min(value(fat), LIMIT_NUTRIENT), isLiquid: drink,
      portionGrams: hasPortion ? Math.min(pg, LIMIT_AMOUNT) : 100, portionName: hasPortion ? portionName.trim() : '',
    }
    let food: Food
    if (editing) { food = editing; update(() => { Object.assign(editing, fields) }) } else {
      food = { id: newId(), category: 'My foods', units: '', isCustom: true, isFavorite: false, lastUsed: null, ...fields }
      update(s => { s.foods.push(food) })
    }
    nav.close()
    toast(editing ? 'Food saved' : `Added ${clean} to your foods`)
    onSaved?.(food)
  }
  const field = (label: string, v: string, set: (s: string) => void) => (
    <div class="formrow"><label>{label}</label><input inputMode="decimal" placeholder="0" value={v} onInput={e => set((e.target as HTMLInputElement).value)} /></div>
  )
  return (
    <>
      <StackHead nav={nav} closeLabel="Cancel" title={editing ? 'Edit food' : 'New food'} right={<button class="navbtn strong" disabled={!valid} onClick={save}>Save</button>} />
      <SheetBody>
        <div class="section-label">Name</div>
        <div class="list">
          <div class="formrow"><input class="wide" style="width:100%" placeholder="e.g. Mum's lasagne" value={name} maxLength={80} onInput={e => setName((e.target as HTMLInputElement).value)} /></div>
          <div class="formrow"><label>This is a drink (measured in ml)</label><Toggle on={drink} onChange={setDrink} /></div>
        </div>
        {duplicate && <div class="caption red" style="margin:-8px 4px 8px">You already have a food with this name.</div>}
        <div class="section-label">Per 100 {unit} (as on the label)</div>
        <div class="list">
          {field('Calories (kcal)', kcal, setKcal)}{field('Protein (g)', protein, setProtein)}{field('Carbs (g)', carbs, setCarbs)}{field('Fat (g)', fat, setFat)}
        </div>
        <div class="section-label">One portion or piece (optional)</div>
        <div class="list">
          <div class="formrow"><input class="wide" style="width:100%" placeholder="e.g. cookie, slice, glass" value={portionName} onInput={e => setPortionName((e.target as HTMLInputElement).value)} /></div>
          {field(drink ? 'Millilitres in one' : 'Grams in one', portionGrams, setPortionGrams)}
        </div>
        <p class="caption" style="margin:0 4px">Then you can log “2 cookies” instead of grams.</p>
      </SheetBody>
    </>
  )
}

export type { Page }
