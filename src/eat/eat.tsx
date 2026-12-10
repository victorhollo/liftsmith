// The Eat tab: food diary, meal plan, recipes and the food list.
import { useState } from 'preact/hooks'
import { startOfDay, now } from '../util'
import { Diary } from './diary'
import { PlanPage } from './plan'
import { RecipesPage } from './recipes'
import { FoodsPage } from './foods'
import { TopBar, Seg } from '../ui'

type Page = 'Diary' | 'Plan' | 'Recipes' | 'Foods'
const PAGES: Page[] = ['Diary', 'Plan', 'Recipes', 'Foods']

// Kept outside the component so switching tabs keeps your place; a new calendar day goes back to today.
let state = { page: 'Diary' as Page, day: startOfDay(now()), seen: startOfDay(now()) }

export function EatTab() {
  const [, redraw] = useState(0)
  const today = startOfDay(now())
  if (state.seen !== today) state = { ...state, day: today, seen: today }
  const set = (p: Partial<typeof state>) => { state = { ...state, ...p }; redraw(x => x + 1) }
  const { page, day } = state
  return (
    <div class="screen">
      <TopBar title="Eat" />
      <div style="margin-bottom:14px"><Seg options={PAGES} value={page} onChange={p => set({ page: p })} /></div>
      {page === 'Diary' && <Diary day={day} setDay={d => set({ day: d })} />}
      {page === 'Plan' && <PlanPage />}
      {page === 'Recipes' && <RecipesPage />}
      {page === 'Foods' && <FoodsPage />}
    </div>
  )
}
