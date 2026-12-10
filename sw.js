const CACHE = 'liftsmith-c954a1a50abb'
const FILES = ["./","./assets/fineli-B2SOzFie.js","./assets/index-CFzha5D5.js","./assets/index-p2vwlsPv.css","./assets/ponyfill-C2wI7zjz.js","./assets/zxing_reader-CaYb0fa_.js","./assets/zxing_reader-DphUacma.wasm","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./manifest.webmanifest"]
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
