import { render } from 'preact'
import './styles.css'
import { load, touch, saveNow } from './model'
import { seed, clearDeadLinks } from './seed'
import { App } from './app'
import { Overlays } from './ui'

async function start() {
  const root = document.getElementById('app')!
  try {
    await load()
  } catch (e) {
    root.innerHTML = `<div class="screen"><h1 class="bigtitle">Liftsmith</h1><p>Couldn't open the saved data on this device: ${String(e)}</p><p class="sub">Private browsing can block storage. Open the app in a normal Safari tab.</p></div>`
    return
  }
  const seeded = seed()
  clearDeadLinks()
  if (import.meta.env.DEV && location.search.includes('demo')) {
    const { seedDemo } = await import('./demo')
    seedDemo(location.search.includes('active'))
  }
  touch()
  if (seeded) saveNow()
  render(<><App /><Overlays /></>, root)
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('service worker', e))
  }
}
start()
