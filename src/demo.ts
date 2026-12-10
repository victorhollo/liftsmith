// Dev-only sample data, the same as the iPhone app's `-demo -demofood -active`.
// Open the dev server with ?demo (add &active for a running workout). Never in the built app.
import { S, newId, type WSet, type Workout } from './model'
import { recomputePRs } from './stats'

export function seedDemo(active: boolean) {
  if (S.workouts.length) return
  const ex = (n: string) => S.exercises.find(e => e.name === n)
  const day = 86400000, now = Date.now()
  const plan: [string, number, number][] = [['Bench Press', 8, 60], ['Squat', 5, 80], ['Lat Pulldown', 10, 50], ['Pull-Up', 6, 0], ['Plank', 45, 0], ['Treadmill Run', 1500, 0]]
  const span = 40
  for (let back = span; back >= 1; back -= 3) {
    const start = now - back * day
    const w: Workout = { id: newId(), name: back % 2 === 0 ? 'Push day' : 'Leg day', startedAt: start, finishedAt: start + (3600 + back * 30) * 1000, notes: '', sets: [] }
    const p = (span - back) / span
    let order = 0
    for (const [name, reps, kg] of plan) {
      const e = ex(name)
      if (!e) continue
      for (let i = 0; i < 3; i++) {
        const bodyweight = kg === 0 && !e.isTimed
        const top = i === 0 && !e.isTimed && !bodyweight
        const s: WSet = {
          id: newId(), ex: e.id, order: order++,
          reps: bodyweight ? reps + Math.floor(p * 5) : top ? Math.max(1, reps - 3) : reps,
          weight: bodyweight || e.isTimed ? 0 : kg + p * 20 + (top ? 5 : 0),
          isDone: true, isPR: false, isWarmup: false, distance: e.muscle === 'Cardio' ? 4 + p * 2 : 0, superset: 0,
        }
        w.sets.push(s)
      }
    }
    S.workouts.push(w)
  }
  const templates: [string, string[]][] = [['Upper body', ['Bench Press', 'Lat Pulldown']], ['Arms', ['Barbell Curl', 'Triceps Pushdown']]]
  templates.forEach(([name, items], position) => {
    S.templates.push({
      id: newId(), name, position,
      items: items.map((n, i) => ({ order: i, ex: ex(n)!.id, sets: 3, reps: 10, weight: 20, warmups: n === 'Bench Press' ? '0.5:8,0.75:4' : null, superset: 0 })),
    })
  })
  ;[82, 81.6, 81.9, 81.2, 80.8, 80.5].forEach((kg, i) => S.weights.push({ id: newId(), date: now + (-30 + i * 6) * day, kg }))
  if (active) {
    const w: Workout = { id: newId(), name: 'Push day', startedAt: now - 1500000, finishedAt: null, notes: '', sets: [] }
    let order = 0
    for (const name of ['Bench Press', 'Treadmill Run']) {
      const e = ex(name)!
      const cardio = e.muscle === 'Cardio'
      if (name === 'Bench Press') e.note = 'Seat height 4, grip one finger wider'
      for (let i = 0; i < 3; i++) {
        w.sets.push({ id: newId(), ex: e.id, order: order++, reps: cardio ? 1500 : 8, weight: cardio ? 0 : 82.5, isDone: i === 0, isPR: false, isWarmup: false, distance: cardio ? 5 : 0, superset: 0 })
      }
    }
    S.workouts.push(w)
  }
  // A month of food, like NutritionTrends.seedFood.
  const menu: [string, number, number, number, number, number][] = [
    ['Demo porridge with banana', 0, 520, 20, 85, 11],
    ['Demo chicken and rice', 1, 880, 62, 98, 20],
    ['Demo salmon pasta', 2, 960, 48, 105, 36],
    ['Demo protein shake', 3, 340, 40, 28, 6],
    ['Demo peanut butter toast', 3, 410, 15, 38, 22],
  ]
  const today = new Date(); today.setHours(0, 0, 0, 0)
  for (let back = 0; back <= 30; back++) {
    const d = new Date(today); d.setDate(d.getDate() - back)
    const weekend = d.getDay() === 0 || d.getDay() === 6
    if (back > 0 && (back % 7 === 3 || back === 12 || back === 13)) continue
    const meals = back === 0 ? [0] : weekend ? [0, 2] : [0, 1, 2, 3, 4]
    const scale = 0.8 + ((back * 5) % 7) * 0.06
    for (const i of meals) {
      const [name, meal, kcal, p, c, f] = menu[i]
      const when = new Date(d); when.setHours([8, 12, 18, 15, 21][i])
      S.entries.push({ id: newId(), date: when.getTime(), meal, name, amount: 100 * scale, isRecipe: false, kcal: kcal * scale, protein: p * scale, carbs: c * scale, fat: f * scale, food: null })
    }
  }
  recomputePRs()
}
