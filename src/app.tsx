// The app shell: one stack of screens per tab, and the tab bar.
import { useNav, setTab, Icon, Tab } from './ui'
import { useStore, activeWorkout } from './model'
import { WorkoutTab } from './workout'
import { ProgressTab } from './progress'
import { ExercisesTab } from './exercises'
import { EatTab } from './eat/eat'

const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: 'workout', label: 'Workout', icon: 'dumbbell' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'exercises', label: 'Exercises', icon: 'list' },
  { id: 'eat', label: 'Eat', icon: 'utensils' },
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
              <Icon name={t.icon} size={24} stroke={t.id === tab ? 2.3 : 1.8} />
              {t.id === 'workout' && live && t.id !== tab && <span style="position:absolute;top:-2px;right:-4px;width:8px;height:8px;border-radius:4px;background:var(--gold)" />}
            </span>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  )
}
