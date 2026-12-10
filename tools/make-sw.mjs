// Writes dist/sw.js: caches every built file so the app opens offline, and swaps to a new build on the next start.
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const dist = 'dist'
const files = []
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (name !== 'sw.js') files.push(relative(dist, p).split('\\').join('/'))
  }
}
walk(dist)
const hash = createHash('sha256')
for (const f of files.sort()) hash.update(f).update(readFileSync(join(dist, f)))
const version = hash.digest('hex').slice(0, 12)
const list = ['./', ...files.filter(f => f !== 'index.html').map(f => './' + f)]

writeFileSync(join(dist, 'sw.js'), `const CACHE = 'liftsmith-${version}'
const FILES = ${JSON.stringify(list)}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return r }).catch(() => caches.match('./')))
    return
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)))
})
`)
console.log('sw.js:', files.length, 'files, version', version)
