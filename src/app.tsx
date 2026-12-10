// The app shell: one stack of screens per tab, and the tab bar.
import type { JSX } from 'preact'
import { useNav, setTab, Tab } from './ui'
import { useStore, activeWorkout } from './model'
import { WorkoutTab } from './workout'
import { ProgressTab } from './progress'
import { ExercisesTab } from './exercises'
import { EatTab } from './eat/eat'

// Drawn after the iPhone app's SF Symbols: figure.strengthtraining.traditional, chart.line.uptrend.xyaxis, list.bullet, fork.knife.
const icons: Record<Tab, JSX.Element> = {
  workout: (
    <svg width="30" height="28" viewBox="0 0 30 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="15" cy="4.2" r="2.7" fill="currentColor" stroke="none" />
      <path d="M2.5 11h25" />
      <rect x="4" y="7.2" width="2.6" height="7.6" rx="1" fill="currentColor" stroke="none" />
      <rect x="23.4" y="7.2" width="2.6" height="7.6" rx="1" fill="currentColor" stroke="none" />
      <path d="M9.5 11l2.6 2.4h5.8L20.5 11" />
      <path d="M12.6 13.6l-.4 4.4h5.6l-.4-4.4" fill="currentColor" />
      <path d="M12.4 18.2l-2.6 3.6 1.4 4.4M17.6 18.2l2.6 3.6-1.4 4.4" />
    </svg>
  ),
  progress: (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 4v20h21" />
      <path d="M7.5 19.5l5-6 4 3.5 7-8" />
      <path d="M18.6 9h5v5" />
    </svg>
  ),
  exercises: (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
      <circle cx="5" cy="7" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="5" cy="14" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="5" cy="21" r="1.9" fill="currentColor" stroke="none" />
      <path d="M10.5 7H25M10.5 14H25M10.5 21H25" />
    </svg>
  ),
  eat: (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 3v7a3.5 3.5 0 0 0 7 0V3M9.5 3v22" />
      <path d="M20.5 25V3c-2.8 1.8-4 6-4 10.5h4" fill="currentColor" />
    </svg>
  ),
}
const tabs: { id: Tab; label: string }[] = [
  { id: 'workout', label: 'Workout' },
  { id: 'progress', label: 'Progress' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'eat', label: 'Eat' },
]

export function App() {
  useStore()
  const { tab, stack } = useNav()
  const top = stack[stack.length - 1]
  const root = tab === 'workout' ? <WorkoutTab /> : tab === 'progress' ? <ProgressTab /> : tab === 'exercises' ? <ExercisesTab /> : <EatTab />
  const live = !!activeWorkout()
  return (
    <>
      {top ? <div key={top.key}>{top.render()}</div> : <div key={'root-' + tab}>{root}</div>}
      <nav class="tabbar">
        {tabs.map(t => (
          <button class={'tab' + (t.id === tab ? ' on' : '')} onClick={() => setTab(t.id)}>
            <span style="position:relative;display:inline-flex">
              {icons[t.id]}
              {t.id === 'workout' && live && t.id !== tab && <span style="position:absolute;top:-2px;right:-4px;width:8px;height:8px;border-radius:4px;background:var(--gold)" />}
            </span>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  )
}
