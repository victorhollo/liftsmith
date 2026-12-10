// Workout tab: the home screen, the running workout, the set editor, the exercise picker and the summary.
import { useEffect, useRef, useState } from 'preact/hooks'
import { S, Workout, WSet, Exercise, ID, Template, update, useStore, newId, exOf, isCardio, counts, finishedWorkouts, activeWorkout } from './model'
import {
  blocks, orderedSets, setsFor, exercisesOf, totalVolume, placeSet, shortSet, setText, pace, duration, durationSteps, durationIndex,
  suggestion, lastSets, warmupsFor, warmupsFromPlan, lastWarmupPlan, updatePR, history, strength, est1RM, maxWeight, maxReps,
  supersetTags, supersetRun, nextSet, restFollows, canSupersetWithNext, supersetWithNext, leaveSuperset, normalizeSupersets,
  plateaus, plateauFor, plateauTitle, plateauAdvice, isSnoozed, snoozePlateau, weekStreak, weekStats, recovery, recoveryWait,
  recoveryMuscles, bestTemplate, xpFor, level, levelTitle, badges, allMuscles,
} from './stats'
import { fmt, thousands, now, weekStart, clock, vibrate, plural } from './util'
import {
  Icon, NavBar, Card, CardTitle, Ring, HoldButton, Stepper, Bar, Wheel, SearchField, openSheet, SheetHead, SheetBody, actionSheet, choiceDialog,
  promptDialog, toast, push, useTick, useReorder, move as moveItem,
} from './ui'
import { useTimer, startRest, addRest, stopRest, stopRestIfStartedBy, restSecondsFor, unlockAudio } from './timer'
import { searchList } from './search'
import { openSettings } from './settings'
import { ExerciseDetail, openAddExercise } from './exercises'
import { BadgeIcon } from './progress'

const defaultReps = (e: Exercise) => (e.isTimed || isCardio(e) ? (isCardio(e) ? 1200 : 30) : 8)

// MARK: Tab root

export function WorkoutTab() {
  useStore()
  const w = activeWorkout()
  return w ? <ActiveWorkout key={w.id} w={w} /> : <Home />
}

function greeting() {
  const h = new Date().getHours()
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening'
}
const standalone = () => (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches

function Home() {
  useStore()
  const streak = weekStreak()
  const done = weekStats(weekStart(now())).workouts
  const goal = S.settings.weeklyGoal
  const stalled = plateaus().filter(p => !isSnoozed(p.name)).slice(0, 2)
  const templates = [...S.templates].sort((a, b) => a.position - b.position)
  const reorder = useReorder(templates.length, (from, to) => update(() => {
    moveItem(templates, from, to).forEach((t, i) => { t.position = i })
  }))
  return (
    <div class="screen home">
      <div class="hstack" style="margin-top:8px;min-height:30px">
        <span class="sub grow" style="font-size:15px">{greeting()}</span>
        {streak > 0 && <span class="streak"><Icon name="flameFill" size={13} />{streak} week streak</span>}
        <button class="gear" onClick={openSettings} aria-label="Settings"><Icon name="gearFill" size={22} /></button>
      </div>
      <h1 class="bigtitle" style="margin:4px 0 24px">Ready to train?</h1>

      {!standalone() && !S.settings.installHintHidden && (
        <div class="hint-box hstack" style="align-items:flex-start">
          <Icon name="smartphone" size={18} />
          <span class="grow">Add Liftsmith to your Home Screen: in Safari tap <b>Share</b>, then <b>Add to Home Screen</b>. It then opens like an app and works offline.</span>
          <button onClick={() => update(s => { s.settings.installHintHidden = true })} aria-label="Hide"><Icon name="x" size={16} /></button>
        </div>
      )}

      <Card>
        <div class="hstack" style="gap:12px">
          <Ring value={done / Math.max(goal, 1)} size={58} stroke={8} color="url(#oliveGradient)" track="rgba(0,0,0,0.08)">
            {done >= goal ? <Icon name="check" class="olive" /> : <b class="num" style="font-size:15px">{done}/{goal}</b>}
          </Ring>
          <div class="grow">
            <div class="ellipsis">Weekly goal</div>
            <div class="sub" style="font-size:15px">{done >= goal ? 'Done this week. Nice work!' : `${goal - done} more this week`}</div>
          </div>
          <Stepper bare value={goal} min={1} max={7} onChange={v => update(s => { s.settings.weeklyGoal = v })} />
        </div>
      </Card>

      <button class="btn" style="margin-bottom:24px" onClick={startEmpty}><Icon name="plus" />Start empty workout</button>

      {stalled.length > 0 && (
        <Card>
          {stalled.map((p, i) => (
            <div style={i > 0 ? 'border-top:0.5px solid var(--line);margin-top:12px;padding-top:12px' : ''}>
              <div class="gold small hstack" style="align-items:flex-start"><Icon name="flat" size={16} />{plateauTitle(p)}</div>
              <p class="caption sub" style="margin:6px 0 8px">{plateauAdvice(p)}</p>
              <button class="pill" onClick={() => update(() => snoozePlateau(p.name))}><Icon name="bellOff" size={14} />Snooze 14 days</button>
            </div>
          ))}
        </Card>
      )}

      {finishedWorkouts().length > 0 && <RecoveryCard />}

      <div class="section-title">Templates</div>
      {templates.length === 0 && (
        <p class="card sub" style="font-size:15px">Finish a workout, then open it in History and tap “Save as template” to reuse it in one tap.</p>
      )}
      {templates.map((t, i) => (
        <div ref={reorder.ref(i)} style={reorder.style(i)} class={reorder.drag?.index === i ? 'dragging' : ''}>
          <TemplateCard t={t} onGrip={e => reorder.start(i, e)} />
        </div>
      ))}
    </div>
  )
}

function TemplateCard({ t, onGrip }: { t: Template; onGrip: (e: PointerEvent) => void }) {
  const exercises = t.items.filter(i => exOf(i.ex)).length
  const sets = t.items.reduce((n, i) => n + i.sets, 0)
  const options = () => actionSheet({
    title: t.name,
    actions: [{ label: 'Delete template', danger: true, run: () => actionSheet({
      title: 'Delete this template?', message: 'Workouts you already did stay in History.',
      actions: [{ label: `Delete ${t.name}`, danger: true, run: () => update(s => { s.templates = s.templates.filter(x => x.id !== t.id) }) }],
    }) }],
  })
  return (
    <div class="card hstack" style="padding:0 6px 0 16px;gap:12px;margin-bottom:12px">
      <HoldButton class="grow hstack" style="padding:16px 0;min-width:0" onTap={() => startTemplate(t)} onHold={onGrip}>
        <div class="grow" style="min-width:0">
          <div class="ellipsis">{t.name}</div>
          <div class="sub" style="font-size:15px;margin-top:4px">{exercises} exercises · {sets} sets</div>
        </div>
        <Icon name="playFill" size={20} class="mint" />
      </HoldButton>
      <button class="iconbtn" style="width:44px;height:44px;color:var(--sub)" onClick={options} aria-label={`Options for ${t.name}`}><Icon name="more" size={22} /></button>
    </div>
  )
}

function RecoveryCard() {
  const rest = recovery()
  const fresh = recoveryMuscles.filter(m => rest[m].readyAt == null)
  const tired = recoveryMuscles.filter(m => rest[m].readyAt != null)
  const pick = bestTemplate(new Set(fresh))
  return (
    <Card>
      <div class="hstack" style="gap:10px;margin-bottom:12px">
        {fresh.length ? <Icon name="boltHeart" size={22} /> : <Icon name="moon" size={20} fill="currentColor" />}
        <span>{fresh.length ? 'Ready to train' : 'Rest day?'}</span>
      </div>
      {fresh.length === 0
        ? <p class="sub" style="font-size:15px">Every muscle group is still recovering. Rest, or do some light cardio.</p>
        : <div class="muscle-grid">{fresh.map(m => <span>{m}</span>)}</div>}
      {tired.length > 0 && (
        <p class="gold caption hstack" style="margin-top:12px;align-items:flex-start;gap:8px"><Icon name="hourglass" size={14} stroke={2.4} />
          <span>Recovering: {tired.map(m => `${m} ${recoveryWait(rest[m])}`).join(' · ')}</span></p>
      )}
      {pick && (
        <button class="hstack" style="width:100%;margin-top:12px;padding:12px;border-radius:14px;background:rgba(0,0,0,0.04)" onClick={() => startTemplate(pick)}>
          <div class="grow"><div class="caption sub">Good fit today</div><div style="margin-top:2px">{pick.name}</div></div>
          <Icon name="playFill" size={20} class="mint" />
        </button>
      )}
    </Card>
  )
}

function startEmpty() {
  if (activeWorkout()) return
  unlockAudio()
  update(s => { s.workouts.push({ id: newId(), name: 'Workout', startedAt: now(), finishedAt: null, notes: '', sets: [] }) })
}

export function startTemplate(t: Template) {
  if (activeWorkout()) return
  unlockAudio()
  update(s => {
    const w: Workout = { id: newId(), name: t.name, startedAt: now(), finishedAt: null, notes: '', sets: [] }
    let order = 0
    for (const item of [...t.items].sort((a, b) => a.order - b.order)) {
      const e = exOf(item.ex)
      if (!e) continue
      const sug = suggestion(e)
      const work = sug?.weight ?? item.weight
      const plan = item.warmups ?? lastWarmupPlan(e.id)
      for (const step of warmupsFromPlan(plan, work)) {
        w.sets.push({ id: newId(), ex: e.id, order: order++, reps: step.reps, weight: step.weight, isDone: false, isPR: false, isWarmup: true, distance: 0, superset: item.superset })
      }
      for (let k = 0; k < item.sets; k++) {
        w.sets.push({ id: newId(), ex: e.id, order: order++, reps: sug?.reps ?? item.reps, weight: work, isDone: false, isPR: false, isWarmup: false, distance: sug?.distance ?? 0, superset: item.superset })
      }
    }
    normalizeSupersets(w)
    s.workouts.push(w)
  })
}

// MARK: The running workout

function ActiveWorkout({ w }: { w: Workout }) {
  useStore()
  const bs = blocks(w)
  const next = nextSet(w)
  const tags = supersetTags(w, next)
  const anyDone = w.sets.some(s => s.isDone)

  const finish = async () => {
    const left = w.sets.filter(s => !s.isDone).length
    if (left > 0) {
      const pick = await choiceDialog({
        title: 'Finish workout?', message: `${left} set${left === 1 ? " isn't" : "s aren't"} ticked off yet.`,
        buttons: [{ label: 'Finish and remove unticked sets', strong: true }, { label: 'Keep going' }],
      })
      if (pick !== 0) return
    }
    stopRest()
    update(() => {
      w.sets = w.sets.filter(s => s.isDone)
      normalizeSupersets(w)
      w.notes = w.notes.trim()
      w.finishedAt = now()
    })
    openSummary(w)
  }
  const discard = () => actionSheet({
    title: 'Discard this workout?',
    actions: [{ label: 'Discard workout', danger: true, run: () => { stopRest(); update(s => { s.workouts = s.workouts.filter(x => x.id !== w.id) }) } }],
  })
  const rename = async () => {
    const name = await promptDialog({ title: 'Rename workout', value: w.name, placeholder: 'Name', ok: 'Save' })
    if (name?.trim()) update(() => { w.name = name.trim() })
  }
  const addExercise = () => openExercisePicker(e => update(() => {
    const sug = suggestion(e)
    w.sets.push({ id: newId(), ex: e.id, order: Math.max(-1, ...w.sets.map(s => s.order)) + 1, reps: sug?.reps ?? defaultReps(e),
      weight: sug?.weight ?? 0, isDone: false, isPR: false, isWarmup: false, distance: sug?.distance ?? 0, superset: 0 })
  }))

  return (
    <div class="screen with-bar">
      <NavBar
        left={<button class="navbtn tint" onClick={discard}>Discard</button>}
        title={<button class="hstack" style="justify-content:center;max-width:100%;gap:4px" onClick={rename}><span class="ellipsis">{w.name}</span><Icon name="edit" size={13} class="sub" /></button>}
        right={<span class="navbtn group tint">
          <button onClick={openSettings} aria-label="Rest time"><Icon name="timer" size={22} /></button>
          <button style={'font-weight:700' + (anyDone ? '' : ';opacity:.4')} disabled={!anyDone} onClick={finish}>Finish</button>
        </span>}
      />
      <SummaryHeader w={w} />
      {bs.map((b, i) => (
        <ExerciseCard key={b.ex} w={w} ex={b.ex} sets={b.sets} position={i} count={bs.length} tag={tags.get(b.ex)} next={next} />
      ))}
      <div class="list" style="margin-top:20px">
        <button class="row tint" style="font-weight:600;gap:10px" onClick={addExercise}><Icon name="circlePlusFill" size={22} />Add exercise</button>
      </div>
      <div class="section-label">Notes</div>
      <div class="list">
        <textarea class="notes" rows={2} placeholder="How did it feel? Anything to remember?" value={w.notes}
          onInput={e => { const t = e.target as HTMLTextAreaElement; w.notes = t.value; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 160) + 'px'; update(() => {}) }} />
      </div>
      <RestBar />
    </div>
  )
}

function SummaryHeader({ w }: { w: Workout }) {
  useTick(1000)
  const secs = Math.max(0, Math.floor((now() - w.startedAt) / 1000))
  return (
    <Card>
      <div class="summary-bar">
        <div><div class="v">{clock(secs)}</div><div class="l">Time</div></div>
        <i />
        <div><div class="v">{thousands(Math.round(totalVolume(w)))}</div><div class="l">Volume (kg)</div></div>
        <i />
        <div><div class="v">{w.sets.filter(s => s.isDone).length}</div><div class="l">Sets done</div></div>
      </div>
    </Card>
  )
}

interface Tag { letter: string; color: string; isNow: boolean }

function ExerciseCard({ w, ex, sets, position, count, tag, next }: { w: Workout; ex: ID; sets: WSet[]; position: number; count: number; tag?: Tag; next?: WSet }) {
  const e = exOf(ex)
  if (!e) return null
  const sug = suggestion(e)
  const plateau = e.isTimed || isCardio(e) ? undefined : plateauFor(e.name)
  const last = lastSets(e.id).map(shortSet)
  const canApply = !!sug && sets.some(s => !s.isDone && !s.isWarmup && (s.weight !== sug.weight || s.reps !== sug.reps || s.distance !== sug.distance))
  let n = 0
  const numbers = new Map(sets.map(s => [s.id, s.isWarmup ? 0 : ++n]))

  const apply = () => update(() => { for (const s of sets) if (!s.isDone && !s.isWarmup && sug) { s.weight = sug.weight; s.reps = sug.reps; s.distance = sug.distance } })
  const addSet = () => update(() => {
    const prev = setsFor(w, e.id).pop()
    placeSet(w, { id: newId(), ex: e.id, order: 0, reps: prev?.reps ?? defaultReps(e), weight: prev?.weight ?? 0, isDone: false, isPR: false,
      isWarmup: false, distance: prev?.distance ?? 0, superset: prev?.superset ?? 0 }, prev)
  })
  const editNote = async () => {
    const v = await promptDialog({ title: `Note for ${e.name}`, message: 'Shows every time you do this exercise.', value: e.note, placeholder: 'Seat height, grip, how it felt…', ok: 'Save' })
    if (v != null) update(() => { e.note = v.trim() })
  }
  const restMenu = () => actionSheet({
    title: 'Rest after each set',
    actions: [0, 30, 45, 60, 90, 120, 150, 180, 240, 300].map(sec => ({
      label: (sec === e.restSeconds ? '✓ ' : '') + (sec === 0 ? 'Default (Settings)' : duration(sec)),
      run: () => update(() => { e.restSeconds = sec }),
    })),
  })
  const showProgress = () => push(() => <ExerciseDetail id={e.id} />)
  const menu = () => {
    const actions = [
      { label: 'See progress', run: showProgress },
      { label: e.note ? 'Edit note' : 'Add note', run: editNote },
      { label: 'Rest after each set…', run: restMenu },
    ]
    if (canAddWarmups(sets, e)) actions.push({ label: 'Add warm-up sets', run: () => update(() => addWarmups(w, e)) })
    if (position > 0) actions.push({ label: 'Move up', run: () => update(() => moveBy(w, e.id, -1)) })
    if (position < count - 1) actions.push({ label: 'Move down', run: () => update(() => moveBy(w, e.id, 1)) })
    if (sets.some(s => !s.isDone)) actions.push({ label: 'Swap exercise', run: () => openExercisePicker(n => update(() => swap(w, e, n))) })
    if (canSupersetWithNext(w, e.id)) actions.push({ label: 'Superset with next exercise', run: () => update(() => supersetWithNext(w, e.id)) })
    if (tag) actions.push({ label: 'Remove from superset', run: () => update(() => leaveSuperset(w, e.id)) })
    actionSheet({
      title: e.name,
      actions: [...actions, { label: 'Remove exercise', danger: true, run: () => actionSheet({
        title: `Remove ${e.name}?`, message: 'Its sets in this workout are deleted.',
        actions: [{ label: 'Remove exercise', danger: true, run: () => update(() => { w.sets = w.sets.filter(s => s.ex !== e.id); normalizeSupersets(w) }) }],
      }) }],
    })
  }

  return (
    <div class="ex-block">
      <div class="ex-headbox">
        {tag && (
          <div class="hstack caption" style={`color:${tag.color};gap:6px`}>
            <Icon name="link" size={13} />Superset {tag.letter}
            {tag.isNow && <span class="ss-now" style={`background:${tag.color}`}>Now {tag.letter}</span>}
          </div>
        )}
        <div class="ex-head">
          <button class="ex-name hstack" style="gap:4px" onClick={showProgress}>
            <span class="ellipsis">{e.name}</span><Icon name="chevronRight" size={13} class="sub" stroke={2.4} />
          </button>
          <span class="muscle-chip">{e.muscle}</span>
          <button class="ex-menu" onClick={menu} aria-label={`Options for ${e.name}`}><Icon name="ellipsisCircle" size={26} /></button>
        </div>
        {(e.restSeconds > 0 || e.note) && (
          <div class="ex-line">
            {e.restSeconds > 0 && <span class="hstack olive" style="gap:4px"><Icon name="timer" size={13} />{duration(e.restSeconds)} rest</span>}
            {e.note && <button class="hstack" style="gap:4px;text-align:left;align-items:flex-start" onClick={editNote}><Icon name="note" size={13} />{e.note}</button>}
          </div>
        )}
        {plateau && <div class="ex-line gold"><Icon name="flat" size={13} />Stuck {plateau.weeks} weeks: try {fmt(plateau.deload)} kg this week, or other reps</div>}
        {sug && canApply && (
          <div><button class="chip-suggest" onClick={apply}><Icon name="sparkles" size={13} />Try {setText(e, sug.weight, sug.reps, sug.distance)} · last {sug.last}</button></div>
        )}
      </div>
      <div class="list sets" style={tag ? `--ss:${tag.color}` : ''}>
        {sets.map(s => {
          const number = numbers.get(s.id) ?? 0
          return <SetRow key={s.id} w={w} e={e} set={s} number={number} isNext={!!tag && s === next} previous={s.isWarmup ? undefined : last[number - 1]} tag={tag?.color} />
        })}
        <button class="row add-set" onClick={addSet}><Icon name="plus" size={20} />Add set</button>
      </div>
    </div>
  )
}

function SetRow({ w, e, set, number, isNext, previous, tag }: { w: Workout; e: Exercise; set: WSet; number: number; isNext: boolean; previous?: string; tag?: string }) {
  const edit = () => openSetEditor(w, set, number)
  const kind = () => actionSheet({
    title: set.isWarmup ? 'Warm-up set' : `Set ${number}`,
    actions: [
      { label: (set.isWarmup ? '' : '✓ ') + 'Normal set', run: () => update(() => { set.isWarmup = false; updatePR(w, set) }) },
      { label: (set.isWarmup ? '✓ ' : '') + 'Warm-up set', run: () => update(() => { set.isWarmup = true; set.isPR = false }) },
      { label: 'Delete set', danger: true, run: () => update(() => { w.sets = w.sets.filter(s => s !== set); normalizeSupersets(w) }) },
    ],
  })
  const tick = () => {
    vibrate(15)
    update(() => {
      set.isDone = !set.isDone
      updatePR(w, set)
    })
    if (set.isDone) {
      if (restFollows(w, set)) startRest(restSecondsFor(e), set.id)
    } else stopRestIfStartedBy(set.id)
  }
  const cardio = isCardio(e)
  const p = cardio ? pace(set.reps, set.distance) : null
  return (
    <div class={'set-row' + (set.isDone ? ' done' : isNext ? ' next' : '')} style={isNext && tag ? `--next:${tag}` : ''}>
      <div class="set-main">
        <button class={'set-num' + (set.isWarmup ? ' warm' : set.isDone ? ' on' : '')} onClick={kind}>{set.isWarmup ? 'W' : number}</button>
        {cardio
          ? <button class="set-val" onClick={edit}>{fmt(set.distance)}<small>km</small></button>
          : <button class="set-val" onClick={edit}>{fmt(set.weight)}<small>kg</small></button>}
        <span class="spacer" />
        {cardio
          ? <button class="set-val right" onClick={edit}><span>{duration(set.reps)}</span>{p && <span class="pace">{p}</span>}</button>
          : <button class="set-val" onClick={edit}>{e.isTimed ? duration(set.reps) : <>{set.reps}<small>reps</small></>}</button>}
        <span class="spacer" />
        {set.isPR && <span class="set-pr"><Icon name="trophy" size={14} fill="currentColor" />PR</span>}
        <button class={'set-check' + (set.isDone ? ' on' : '')} onClick={tick} aria-label={set.isDone ? 'Untick set' : 'Tick off set'}>
          {set.isDone ? <Icon name="checkCircleFill" size={30} /> : <Icon name="circleOutline" size={30} />}
        </button>
      </div>
      {previous && <div class="set-last">last {previous}</div>}
    </div>
  )
}

function canAddWarmups(sets: WSet[], e: Exercise) {
  return !e.isTimed && !isCardio(e) && !sets.some(s => s.isWarmup) && (sets.find(s => !s.isWarmup)?.weight ?? 0) >= 20
}
function addWarmups(w: Workout, e: Exercise) {
  const first = setsFor(w, e.id).find(s => !s.isWarmup)
  if (!first) return
  const plan = warmupsFor(first.weight)
  if (!plan.length) return
  const start = first.order
  for (const s of w.sets) if (s.order >= start) s.order += plan.length
  plan.forEach((step, i) => w.sets.push({ id: newId(), ex: e.id, order: start + i, reps: step.reps, weight: step.weight, isDone: false, isPR: false, isWarmup: true, distance: 0, superset: first.superset }))
}
function renumber(w: Workout, order: ID[]) {
  let n = 0
  for (const ex of order) for (const s of setsFor(w, ex)) s.order = n++
}
const groupOf = (w: Workout, ex: ID) => setsFor(w, ex)[0]?.superset ?? 0
/** Moves an exercise one place up (-1) or down (+1). A plain exercise jumps over a whole superset. */
function moveBy(w: Workout, ex: ID, offset: number) {
  const order = exercisesOf(w)
  const i = order.indexOf(ex)
  if (i < 0 || i + offset < 0 || i + offset >= order.length) return
  const neighbour = order[i + offset]
  if (groupOf(w, ex) !== 0 && groupOf(w, neighbour) !== groupOf(w, ex)) leaveSuperset(w, ex)
  if (groupOf(w, ex) !== 0) {
    [order[i], order[i + offset]] = [order[i + offset], order[i]]
  } else {
    const run = supersetRun(w, neighbour)
    order.splice(i, 1)
    if (offset < 0) order.splice(order.indexOf(run[0]), 0, ex)
    else order.splice(order.indexOf(run[run.length - 1]) + 1, 0, ex)
  }
  renumber(w, order)
  normalizeSupersets(w)
}
/** Hands the sets that aren't done yet to another exercise (done ones stay, they really happened). */
function swap(w: Workout, old: Exercise, nu: Exercise) {
  if (old.id === nu.id) return
  const sug = suggestion(nu)
  const kindChanged = nu.isTimed !== old.isTimed || isCardio(nu) !== isCardio(old)
  for (const s of setsFor(w, old.id)) {
    if (s.isDone) continue
    s.ex = nu.id
    s.isPR = false
    if (sug && !s.isWarmup) { s.weight = sug.weight; s.reps = sug.reps; s.distance = sug.distance }
    else if (kindChanged) { s.reps = defaultReps(nu); s.distance = 0; if (isCardio(nu)) s.weight = 0 }
  }
  for (const s of setsFor(w, old.id)) s.superset = 0
  normalizeSupersets(w)
}

// MARK: Rest timer bar

function RestBar() {
  const t = useTimer()
  useTick(250)
  if (!t.endsAt) return null
  const left = Math.max(0, Math.ceil((t.endsAt - now()) / 1000))
  const share = Math.max(0, Math.min(1, (t.endsAt - now()) / (t.total * 1000)))
  return (
    <div class="restbar">
      <Ring value={share} size={38} stroke={4} color="#fff" track="rgba(255,255,255,0.2)" />
      <div class="grow" style="line-height:1.1">
        <div style="font-size:12px;opacity:.75">Rest</div>
        <div class="t">{clock(left)}</div>
      </div>
      <button onClick={() => addRest(-15)}>−15</button>
      <button onClick={() => addRest(15)}>+15</button>
      <button onClick={stopRest} aria-label="Skip rest"><Icon name="skip" size={16} /></button>
    </div>
  )
}

// MARK: Set editor

const weightValues = Array.from({ length: 1001 }, (_, i) => i / 2)
const distanceValues = Array.from({ length: 1001 }, (_, i) => i / 10)
const repValues = Array.from({ length: 100 }, (_, i) => i + 1)

export function openSetEditor(w: Workout, set: WSet, number: number) {
  openSheet(close => <SetEditor w={w} set={set} number={number} close={close} />)
}

function SetEditor({ w, set, number, close }: { w: Workout; set: WSet; number: number; close: () => void }) {
  const e = exOf(set.ex)
  const cardio = isCardio(e), timed = !!e?.isTimed || cardio
  const [weight, setWeight] = useState(set.weight)
  const [reps, setReps] = useState(set.reps)
  const [distance, setDistance] = useState(set.distance)
  const latest = useRef({ weight, reps, distance })
  latest.current = { weight, reps, distance }
  const commit = () => {
    const v = latest.current
    if (set.weight === v.weight && set.reps === v.reps && set.distance === v.distance) return
    update(() => { set.weight = v.weight; set.reps = v.reps; set.distance = v.distance; updatePR(w, set) })
  }
  // Saved once the wheels rest and when the sheet closes.
  useEffect(() => { const t = setTimeout(commit, 400); return () => clearTimeout(t) }, [weight, reps, distance])
  useEffect(() => commit, [])

  const hints = e && !timed && !set.isWarmup ? strength(history(e)) : null
  const today = Math.max(0, ...w.sets.filter(s => s.ex === set.ex && counts(s) && s !== set).map(s => est1RM(s.weight, s.reps)))
  const record = !!hints && weight > 0 && est1RM(weight, reps) > Math.max(hints.best, today)
  const weightHint = () => {
    if (!hints || weight <= 0) return ' '
    const most = maxReps(weight, hints.current)
    return most === 0 ? 'above your max' : most > 30 ? '30+ reps' : `≈ ${most} rep${most === 1 ? '' : 's'} max`
  }
  const steps = cardio ? [-1, -0.5, -0.1, 0.1, 0.5, 1] : [-10, -5, -2.5, 2.5, 5, 10]
  const jump = (step: number) => {
    vibrate(8)
    if (cardio) setDistance(d => Math.min(100, Math.max(0, Math.round((d + step) * 10) / 10)))
    else setWeight(x => Math.min(500, Math.max(0, x + step)))
  }
  return (
    <SheetBody>
      <div class="center" style="margin:4px 0 14px">
        <div>{set.isWarmup ? 'Warm-up set' : `Set ${number}`}</div>
        {e && <div class="sub small ellipsis">{e.name}</div>}
      </div>
      <div class="wheels">
        <div class="vstack" style="flex:1;align-items:center">
          {cardio
            ? <Wheel values={distanceValues} index={Math.round(distance * 10)} onChange={i => setDistance(distanceValues[i])} format={v => fmt(v)} label="km" />
            : <Wheel values={weightValues} index={Math.round(weight * 2)} onChange={i => setWeight(weightValues[i])} format={v => fmt(v)} label="kg" />}
          {hints && <div class="caption sub">{weightHint()}</div>}
        </div>
        <div class="vstack" style="flex:1;align-items:center">
          {timed
            ? <Wheel values={durationSteps} index={durationIndex(reps)} onChange={i => setReps(durationSteps[i])} format={v => duration(v)} label="time" />
            : <Wheel values={repValues} index={Math.max(0, reps - 1)} onChange={i => setReps(repValues[i])} format={v => String(v)} label="reps" />}
          {hints && <div class="caption sub">≈ {fmt(maxWeight(reps, hints.current))} kg max</div>}
        </div>
      </div>
      {cardio && <div class="center sub small" style="margin-top:8px">Pace {pace(reps, distance) ?? '–'}</div>}
      {hints && (
        <div class="center gold small hstack" style={`justify-content:center;margin-top:8px;transition:opacity .2s;opacity:${record ? 1 : 0}`}>
          <Icon name="trophy" size={15} fill="currentColor" />New record if you make it
        </div>
      )}
      <div class="hstack" style="margin:14px 0 16px;gap:6px">
        {steps.map(s => <button class="pill plain grow" style="justify-content:center;font-family:var(--round)" onClick={() => jump(s)}>{s > 0 ? '+' : '−'}{fmt(Math.abs(s))}</button>)}
      </div>
      <button class="btn" onClick={() => { commit(); close() }}>Done</button>
    </SheetBody>
  )
}

// MARK: Exercise picker

export function openExercisePicker(onPick: (e: Exercise) => void, title = 'Add exercise') {
  openSheet(close => <ExercisePicker title={title} onPick={e => { close(); onPick(e) }} />, { full: true })
}

function ExercisePicker({ title, onPick }: { title: string; onPick: (e: Exercise) => void }) {
  useStore()
  const [q, setQ] = useState('')
  const all = [...S.exercises].sort((a, b) => a.name.localeCompare(b.name))
  const shown = q.trim() ? searchList(all, q, e => e.name) : all
  const muscles = [...allMuscles, ...[...new Set(all.map(e => e.muscle))].filter(m => !allMuscles.includes(m)).sort()]
  const create = () => openAddExercise(q.trim(), onPick)
  return (
    <>
      <SheetHead title={title} right={<button class="navbtn" onClick={create} aria-label="New exercise"><Icon name="plus" /></button>} />
      <SheetBody>
        <SearchField value={q} onInput={setQ} placeholder="Search exercises" autoFocus />
        {shown.length === 0 && q.trim() && (
          <div class="empty">
            <p>No “{q.trim()}”</p>
            <button class="btn small" style="margin:14px auto 0" onClick={create}>Create “{q.trim()}”</button>
          </div>
        )}
        {q.trim()
          ? shown.length > 0 && <div class="list" style="margin-top:12px">{shown.map(e => <PickRow e={e} onPick={onPick} />)}</div>
          : muscles.map(m => {
            const items = shown.filter(e => e.muscle === m)
            return items.length ? (
              <>
                <div class="section-label">{m}</div>
                <div class="list">{items.map(e => <PickRow e={e} onPick={onPick} />)}</div>
              </>
            ) : null
          })}
      </SheetBody>
    </>
  )
}
function PickRow({ e, onPick }: { e: Exercise; onPick: (e: Exercise) => void }) {
  return (
    <button class="row" onClick={() => onPick(e)}>
      <span class="grow">{e.name}</span>
      <span class="muscle-chip">{e.muscle}</span>
    </button>
  )
}

// MARK: Summary after Finish

function openSummary(w: Workout) {
  openSheet(close => <WorkoutSummary w={w} close={close} />, { full: true })
}

export function workoutMinutesText(w: Workout) {
  const m = Math.floor(((w.finishedAt ?? now()) - w.startedAt) / 60000)
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
}

export function shareText(w: Workout) {
  const lines = [`${w.name} – ${workoutMinutesText(w)}, ${thousands(Math.round(totalVolume(w)))} kg`]
  for (const ex of exercisesOf(w)) {
    const sets = setsFor(w, ex).filter(counts)
    if (!sets.length) continue
    lines.push(`• ${exOf(ex)?.name ?? 'Exercise'}: ` + sets.map(summary).join(', '))
  }
  const prs = w.sets.filter(s => s.isPR).length
  if (prs > 0) lines.push(`🏆 ${prs} PR${prs === 1 ? '' : 's'}`)
  lines.push('Logged with Liftsmith')
  return lines.join('\n')
}
/** "80 kg × 8", "1.5 km · 10 min", the way a set is written out. */
export const summary = (s: WSet) => setText(exOf(s.ex), s.weight, s.reps, s.distance)

export async function shareWorkout(w: Workout) {
  const text = shareText(w)
  try {
    if (navigator.share) { await navigator.share({ text }); return }
  } catch (err) { if ((err as Error).name === 'AbortError') return }
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard') } catch { toast('Could not share') }
}

function WorkoutSummary({ w, close }: { w: Workout; close: () => void }) {
  useStore()
  const others = finishedWorkouts().filter(x => x.id !== w.id)
  const earned = xpFor(w)
  const before = others.reduce((t, x) => t + xpFor(x), 0)
  const lv = level(before + earned)
  const lvBefore = level(before).level
  const prs = orderedSets(w).filter(s => s.isPR)
  const weekCount = weekStats(weekStart(now())).workouts
  const fresh = badges().filter(b => b.unlockedAt === w.startedAt)
  const best = (sets: WSet[]) => sets.reduce<WSet | undefined>((a, b) => !a || b.distance > a.distance || (b.distance === a.distance && (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps))) ? b : a, undefined)
  return (
    <>
      <SheetBody>
        <div class="center" style="margin:8px 0 18px">
          <div class="olive"><Icon name="rosette" size={56} stroke={1.5} /></div>
          <h2 style="font-size:28px;margin-top:6px">Workout complete</h2>
          <div class="sub small">{w.name}</div>
        </div>
        <div class="stat-grid mb">
          <div class="stat"><div class="v">{workoutMinutesText(w)}</div><div class="l">Time</div></div>
          <div class="stat"><div class="v">{thousands(Math.round(totalVolume(w)))} kg</div><div class="l">Volume</div></div>
          <div class="stat"><div class="v">{w.sets.filter(counts).length}</div><div class="l">Sets</div></div>
        </div>
        <Card>
          <div class="hstack" style="margin-bottom:10px">
            <b class="num olive grow" style="font-size:24px">+{earned} XP</b>
            <span class={'small ' + (lv.level > lvBefore ? 'gold' : 'sub')}>{lv.level > lvBefore ? `Level up! Level ${lv.level}` : `Level ${lv.level} · ${levelTitle(lv.level)}`}</span>
          </div>
          <Bar value={lv.into / Math.max(lv.need, 1)} />
          <div class="caption sub" style="margin-top:8px">Weekly goal: {weekCount} of {S.settings.weeklyGoal} workouts</div>
        </Card>
        {fresh.length > 0 && (
          <Card>
            <CardTitle icon="rosette">{fresh.length === 1 ? 'New badge!' : `${fresh.length} new badges!`}</CardTitle>
            {fresh.map(b => (
              <div class="hstack" style="gap:12px;margin-top:8px">
                <BadgeIcon b={b} size={44} />
                <div><div class="small">{b.title}</div><div class="caption sub">{b.detail}</div></div>
              </div>
            ))}
          </Card>
        )}
        {prs.length > 0 && (
          <Card>
            <CardTitle icon="trophy">{plural(prs.length, 'new personal record', 'new personal records')}</CardTitle>
            {prs.map(s => <div class="hstack small" style="margin-top:6px"><span class="grow">{exOf(s.ex)?.name ?? 'Exercise'}</span><span>{summary(s)}</span></div>)}
          </Card>
        )}
        <Card>
          <CardTitle>Exercises</CardTitle>
          {exercisesOf(w).map(ex => {
            const sets = setsFor(w, ex).filter(counts)
            const top = best(sets)
            return <div class="hstack small" style="margin-top:6px"><span class="grow">{exOf(ex)?.name ?? 'Exercise'}</span><span class="sub">{sets.length} × {top ? summary(top) : '–'}</span></div>
          })}
          {w.notes && <p class="caption sub hstack" style="margin-top:10px;align-items:flex-start"><Icon name="note" size={14} />{w.notes}</p>}
        </Card>
        <div class="hstack" style="gap:12px;margin-top:6px">
          <button class="btn secondary" onClick={() => shareWorkout(w)}><Icon name="share" />Share</button>
          <button class="btn" onClick={close}>Done</button>
        </div>
      </SheetBody>
    </>
  )
}
