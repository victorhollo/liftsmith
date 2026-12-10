// The rest timer: survives a reload, beeps when it's over (while the app is open).
import { useEffect, useState } from 'preact/hooks'
import { S, Exercise } from './model'

interface TimerState { endsAt: number | null; total: number; by: number | null }
let state: TimerState = (() => {
  try {
    const t = JSON.parse(localStorage.getItem('restTimer') ?? '') as TimerState
    if (t && t.endsAt && t.endsAt > Date.now()) return t
  } catch { /* none saved */ }
  return { endsAt: null, total: 90, by: null }
})()
const listeners = new Set<() => void>()
let ticker: number | undefined
let finishedCount = 0
const save = () => localStorage.setItem('restTimer', JSON.stringify(state))
const emit = () => listeners.forEach(l => l())

export function useTimer() {
  const [, set] = useState(0)
  useEffect(() => {
    const l = () => set(v => v + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  return state
}
export const timerState = () => state
export const restFinishedCount = () => finishedCount

export function restSecondsFor(e?: Exercise): number {
  return e && e.restSeconds > 0 ? e.restSeconds : S.settings.restSeconds
}

export function startRest(seconds: number, by?: number) {
  unlockAudio()
  state = { endsAt: Date.now() + seconds * 1000, total: seconds, by: by ?? null }
  save()
  schedule()
  emit()
}
export function addRest(seconds: number) {
  if (!state.endsAt || state.endsAt <= Date.now()) {
    if (seconds > 0) startRest(seconds)
    return
  }
  const left = state.endsAt - Date.now() + seconds * 1000
  if (left <= 0) { stopRest(); return }
  state = { ...state, endsAt: Date.now() + left, total: Math.max(state.total + seconds, 1) }
  save()
  schedule()
  emit()
}
export function stopRestIfStartedBy(id: number) {
  if (state.by === id) stopRest()
}
export function stopRest() {
  state = { endsAt: null, total: state.total, by: null }
  save()
  clearInterval(ticker)
  emit()
}
function schedule() {
  clearInterval(ticker)
  ticker = window.setInterval(() => {
    if (state.endsAt && Date.now() >= state.endsAt) {
      clearInterval(ticker)
      // Only when the app is in front: a beep long after you came back would be odd.
      if (document.visibilityState === 'visible' && Date.now() - state.endsAt < 5000) beep()
      finishedCount++
      state = { endsAt: null, total: state.total, by: null }
      save()
    }
    emit()
  }, 250)
}
if (state.endsAt) schedule()

// MARK: Sound

let audio: AudioContext | null = null
/** iPhones only allow sound after a tap, so the first tap that starts a timer wakes the audio up. */
export function unlockAudio() {
  try {
    audio ??= new (window.AudioContext || (window as any).webkitAudioContext)()
    if (audio.state === 'suspended') audio.resume()
  } catch { /* no audio */ }
}
export function beep() {
  try {
    if (!audio) return
    const t0 = audio.currentTime
    for (const [i, f] of [[0, 880], [0.18, 880], [0.36, 1175]] as const) {
      const o = audio.createOscillator(), g = audio.createGain()
      o.frequency.value = f
      o.type = 'sine'
      g.gain.setValueAtTime(0.0001, t0 + i)
      g.gain.exponentialRampToValueAtTime(0.35, t0 + i + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i + 0.16)
      o.connect(g).connect(audio.destination)
      o.start(t0 + i)
      o.stop(t0 + i + 0.18)
    }
    navigator.vibrate?.([200, 100, 200])
  } catch { /* no audio */ }
}
