// Screens that go online: AI estimates (name or photo), Open Food Facts search and the barcode scanner.
import { useEffect, useRef, useState } from 'preact/hooks'
import { S, Food, newId, update } from '../model'
import { trim, whole, pickFile, shrinkImage, blobToBase64 } from '../util'
import { Icon, SheetBody, alertDialog } from '../ui'
import { openAIKey } from '../settings'
import { SheetNav, StackHead } from './stack'
import { AmountPage, per100 } from './picker'
import { estimateText, estimatePhoto, errorText, AIEstimate, servingKcal, servingRange, confLabel, packageQuery, uniqueName, PHOTO_NOTE_LIMIT, cleanNote } from './ai'
import { searchOFF, lookupBarcode, offPreview, importOFF, offTitle, bestMatch, OFFProduct, OFF_CREDIT, OFFError } from './off'
import { loadFineli, searchFineli } from './fineli'

type Pick = (food: Food, grams: number) => void

/** Runs `go` now, or after the user saves a Groq key. */
export function aiRowNeedsKey(go: () => void, o: { intro?: string; sentNote?: string } = {}) {
  if (S.settings.groqKey) go()
  else openAIKey({ ...o, onSaved: go })
}

function Loading({ text }: { text: string }) {
  return <div class="empty"><span class="spinner" /><p style="margin-top:14px">{text}</p></div>
}
function Failed({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div class="empty">
      <Icon name="alert" size={36} class="faint" />
      <p style="margin:12px 0 16px;color:var(--text)">{text}</p>
      <button class="btn small" style="margin:0 auto" onClick={retry}>Try again</button>
    </div>
  )
}

// MARK: Open Food Facts search

export function OFFSearchPage({ nav, query, onPick }: { nav: SheetNav; query: string; onPick: Pick }) {
  const [state, setState] = useState<{ phase: 'loading' } | { phase: 'failed'; text: string } | { phase: 'done'; items: OFFProduct[] }>({ phase: 'loading' })
  const run = () => {
    setState({ phase: 'loading' })
    const ctl = new AbortController()
    searchOFF(query, ctl.signal)
      .then(items => setState({ phase: 'done', items }))
      .catch(e => { if (!ctl.signal.aborted) setState({ phase: 'failed', text: e instanceof OFFError ? e.message : 'Open Food Facts did not answer properly. Try again in a bit.' }) })
    return () => ctl.abort()
  }
  useEffect(run, [])
  const open = (p: OFFProduct) => nav.push(n => (
    <AmountPage nav={n} food={offPreview(p)} grams={100} button="Add" onSave={g => onPick(importOFF(p), g)} />
  ))
  return (
    <>
      <StackHead nav={nav} title="Products" />
      <SheetBody>
        {state.phase === 'loading' && <Loading text={`Searching Open Food Facts for “${query}”…`} />}
        {state.phase === 'failed' && <Failed text={state.text} retry={run} />}
        {state.phase === 'done' && (state.items.length === 0
          ? <div class="empty">No product called “{query}”.<br />Try fewer or different words, or ask the AI instead.</div>
          : <>
            <div class="list">{state.items.map(p => (
              <button class="row" onClick={() => open(p)}>
                <div class="grow"><div>{offTitle(p)}</div><div class="caption">{per100(p)}</div></div>
                <Icon name="chevronRight" size={18} class="chev" />
              </button>
            ))}</div>
            <p class="caption" style="margin:0 4px">{OFF_CREDIT}</p>
          </>)}
      </SheetBody>
    </>
  )
}

// MARK: AI estimate

type Phase =
  | { k: 'loading' }
  | { k: 'failed'; text: string }
  | { k: 'refused'; notFood: boolean; reason: string; suggestions: string[] }
  | { k: 'done'; e: AIEstimate; food: Food }

export function AIEstimatePage({ nav, dish = '', photo, note = '', onPick }: { nav: SheetNav; dish?: string; photo?: string; note?: string; onPick: Pick }) {
  const [asking, setAsking] = useState(dish)
  const [phase, setPhase] = useState<Phase>({ k: 'loading' })
  const [lookingUp, setLookingUp] = useState(false)
  const [pkg, setPkg] = useState<OFFProduct | null>(null)
  const [pkgMissing, setPkgMissing] = useState(false)
  const [usePhoto, setUsePhoto] = useState(false)
  const ctl = useRef<AbortController | null>(null)
  const load = async (what: string) => {
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setPhase({ k: 'loading' }); setPkg(null); setPkgMissing(false); setUsePhoto(false)
    try {
      let out
      if (photo) out = await estimatePhoto(photo, note, c.signal)
      else {
        await loadFineli().catch(() => {})
        const hints = searchFineli(what, 5).map(f => ({ name: f.nameEn, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat }))
        out = await estimateText(what, hints, c.signal)
      }
      if (c.signal.aborted) return
      if (out.kind !== 'estimate') { setPhase({ k: 'refused', notFood: out.kind === 'notFood', reason: out.reason, suggestions: out.suggestions }); return }
      const e = out.e
      const q = photo ? packageQuery(e) : null
      if (q) {
        setLookingUp(true)
        const found = await searchOFF(q, c.signal).catch(() => null)
        setLookingUp(false)
        if (c.signal.aborted) return
        const match = found ? bestMatch(found, e.brand, e.productName) : null
        setPkg(match); setPkgMissing(!match)
      }
      const food: Food = { id: -1, name: e.name, category: 'My foods', kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat,
        portionGrams: e.portionGrams, portionName: e.portionName, isLiquid: e.isDrink, units: '', isCustom: true, isFavorite: false, lastUsed: null }
      setPhase({ k: 'done', e, food })
    } catch (err) {
      if (c.signal.aborted) return
      setPhase({ k: 'failed', text: errorText(err) })
    }
  }
  useEffect(() => { load(asking); return () => ctl.current?.abort() }, [])
  const savedName = (typed: string, fallback: string) => {
    const name = typed.split(/\s+/).filter(Boolean).join(' ').slice(0, 60) || fallback
    const taken = new Set(S.foods.map(f => f.name.toLowerCase()))
    if (photo) return uniqueName(name, taken)
    return taken.has(name.toLowerCase()) ? name + ' (AI estimate)' : name
  }
  const noteBlock = photo && (
    <>
      {note && <div class="caption" style="margin-top:6px">Your note: {note}</div>}
      <button class="link small" style="margin-top:6px" onClick={nav.pop}>{note ? 'Change the note and estimate again' : 'Add a note and estimate again'}</button>
    </>
  )
  if (phase.k === 'done') {
    const e = phase.e
    if (pkg && !usePhoto) {
      return (
        <AmountPage key="pkg" nav={nav} food={offPreview(pkg)} grams={e.servingGrams} button="Add" onSave={g => onPick(importOFF(pkg), g)}
          note={<div class="hint-box vstack" style="gap:4px">
            <div class="hstack" style="align-items:flex-start"><Icon name="layers" size={18} /><div>
              From the package database - check it matches your product.<br />
              {offTitle(pkg)}: {per100(pkg)}.<br />Tip: scanning the barcode gives exact numbers.<br />Product data: Open Food Facts (ODbL).
            </div></div>
            {noteBlock}
            <button class="link small" onClick={() => setUsePhoto(true)}>Use photo estimate instead</button>
          </div>} />
      )
    }
    const [lo, hi] = servingRange(e)
    const count = e.servingCount === 1 ? '1' : `${trim(e.servingCount)} ×`
    const lines: string[] = []
    if (photo) lines.push(e.labelRead ? 'Numbers read from the nutrition table in your photo - check they are right.'
      : pkgMissing ? 'Could not find this product - estimate from the photo, may be off.' : 'Estimated from your photo - rough guess, check the amounts.')
    lines.push(`AI estimate: ${confLabel(e.confidence).toLowerCase()}. About ${whole(servingKcal(e))} kcal for ${count} ${e.portionName} (${whole(e.servingGrams)} ${e.isDrink ? 'ml' : 'g'}), roughly ${lo} to ${hi}.`)
    if (e.disagreed) lines.push('Two tries gave different answers, so this is the middle.')
    if (e.assumptions) lines.push(`Assumed: ${e.assumptions}`)
    if (e.ingredients.length > 1) lines.push('Counted: ' + e.ingredients.slice(0, 6).map(i => `${whole(i.grams)} g ${i.name.toLowerCase()}`).join(', ') + (e.ingredients.length > 6 ? ', ...' : ''))
    lines.push('Real numbers can differ. Edit the food later if you know better.')
    if (photo && e.packaged && !e.labelRead) lines.push('Tip: scanning the barcode gives exact numbers.')
    return (
      <AmountPage key="ai" nav={nav} food={phase.food} grams={e.servingGrams} button="Add" nameEdit={e.name}
        onSave={(g, typed) => {
          const food: Food = { ...phase.food, id: newId(), name: savedName(typed, e.name) }
          update(s => { s.foods.push(food) })
          onPick(food, g)
        }}
        note={<div class="hint-box">
          <div class="hstack" style="align-items:flex-start"><Icon name="sparkles" size={18} /><div>{lines.map(l => <div>{l}</div>)}</div></div>
          {noteBlock}
          {pkg && <button class="link small" style="margin-top:6px" onClick={() => setUsePhoto(false)}>Use package numbers</button>}
        </div>} />
    )
  }
  return (
    <>
      <StackHead nav={nav} title={photo ? 'Estimate from photo' : 'AI estimate'} />
      <SheetBody>
        {phase.k === 'loading' && <Loading text={lookingUp ? 'Looking up the product…' : photo ? 'Looking at your photo…' : `Asking AI about “${asking}”…`} />}
        {phase.k === 'failed' && <Failed text={phase.text} retry={() => load(asking)} />}
        {phase.k === 'refused' && (
          <div class="empty vstack" style="align-items:center">
            <Icon name={phase.notFood ? 'x' : 'info'} size={40} class="faint" />
            <h3 style="color:var(--text);font-size:20px">{photo ? (phase.notFood ? 'This photo does not show food' : "Can't tell what is in this photo")
              : phase.notFood ? `“${asking}” is not food` : `Not sure what “${asking}” is`}</h3>
            {noteBlock}
            <p>{phase.reason || (phase.notFood ? 'No calories were made up for it.' : photo ? 'Try again with more light, closer to the food.' : 'Try a clearer name, for example the dish and its main ingredient.')}</p>
            {phase.suggestions.length > 0 && <div class="caption" style="margin-top:6px">Did you mean</div>}
            {phase.suggestions.map(s => <button class="btn secondary small" style="width:100%" onClick={() => { setAsking(s); load(s) }}>{s}</button>)}
            <p class="caption">{photo ? 'Go back and try another photo, or add the food yourself with New food.' : 'Go back and change the words, or add the food yourself with New food.'}</p>
          </div>
        )}
      </SheetBody>
    </>
  )
}

// MARK: Photo

const PHOTO_INTRO = 'To estimate a meal from a photo, the app sends the picture to an AI. It is a free service from Groq and needs your own free account.'
const PHOTO_SENT = 'The photo you take or choose is sent to Groq and is not saved in this app. For a packaged product, its name is looked up in Open Food Facts. Free services may keep or reuse what you send, so do not photograph anything private. The key stays in this browser on this phone.'

/** Take or choose a photo, add a note, then estimate it. */
export function choosePhoto(nav: SheetNav, onPick: Pick) {
  aiRowNeedsKey(async () => {
    const file = await pickFile('image/*')
    if (!file) return
    let jpeg: Blob
    try { jpeg = await shrinkImage(file, 768, 0.7) } catch { alertDialog('Photo', 'Could not read that photo.'); return }
    const b64 = await blobToBase64(jpeg)
    const url = URL.createObjectURL(jpeg)
    nav.push(n => <PhotoNotePage nav={n} url={url} onEstimate={note => n.push(m => <AIEstimatePage nav={m} photo={b64} note={note} onPick={onPick} />)} />)
  }, { intro: PHOTO_INTRO, sentNote: PHOTO_SENT })
}

function PhotoNotePage({ nav, url, onEstimate }: { nav: SheetNav; url: string; onEstimate: (note: string) => void }) {
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(0)
  useEffect(() => () => URL.revokeObjectURL(url), [])
  return (
    <>
      <StackHead nav={nav} title="Estimate from photo" />
      <SheetBody>
        <img src={url} alt="" style="width:100%;max-height:300px;object-fit:cover;border-radius:16px;margin-bottom:14px" />
        <div class="small" style="margin-bottom:6px">Note for the AI (optional)</div>
        <textarea class="field" rows={3} maxLength={PHOTO_NOTE_LIMIT} placeholder="For example: 300 g cooked rice, 2 dl milk, no sauce" value={note}
          onInput={e => setNote((e.target as HTMLTextAreaElement).value.slice(0, PHOTO_NOTE_LIMIT))} />
        <div class="hstack caption" style="margin:4px 2px 14px"><span class="grow">Amounts, sizes, brand or cooking make it more accurate.</span><span>{note.length}/{PHOTO_NOTE_LIMIT}</span></div>
        <button class="btn" onClick={() => { setSent(sent + 1); onEstimate(cleanNote(note)) }}><Icon name="sparkles" />Estimate</button>
        {sent > 0 && <p class="caption" style="margin-top:10px">The free plan allows about one photo a minute, so right away it may ask you to wait a little.</p>}
        <p class="caption" style="margin-top:10px">The photo and your note are sent to Groq and are not saved in this app. Free services may keep or reuse what you send, so do not photograph or write anything private.</p>
      </SheetBody>
    </>
  )
}

// MARK: Barcode

const FORMATS = ['ean_13', 'ean_8', 'upc_e', 'upc_a']
interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
let detectorPromise: Promise<Detector> | null = null
function getDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const Native = (window as any).BarcodeDetector
    if (Native) {
      try { const have: string[] = await Native.getSupportedFormats(); if (have.includes('ean_13')) return new Native({ formats: FORMATS.filter(f => have.includes(f)) }) } catch { /* use the bundled one */ }
    }
    const [lib, wasm] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')])
    lib.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } })
    return new lib.BarcodeDetector({ formats: FORMATS as any }) as unknown as Detector
  })().catch(e => { detectorPromise = null; throw e })
  return detectorPromise
}

export function ScannerPage({ nav, onPick }: { nav: SheetNav; onPick: Pick }) {
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<'starting' | 'scanning' | 'nocamera' | 'looking'>('starting')
  const [found, setFound] = useState<OFFProduct | null>(null)
  const [typed, setTyped] = useState('')
  const [round, setRound] = useState(0)
  const busy = useRef(false)
  const lookUp = async (code: string) => {
    if (busy.current) return
    busy.current = true
    setStatus('looking')
    try {
      const p = await lookupBarcode(code)
      if (p) { setFound(p); return }
      await alertDialog('Barcode', `Open Food Facts has no usable numbers for barcode ${code}. Add the food yourself with New food.`)
    } catch (e) {
      await alertDialog('Barcode', e instanceof OFFError ? e.message : 'Could not look up the barcode.')
    } finally { busy.current = false }
    setRound(r => r + 1)
  }
  useEffect(() => {
    if (found) return
    let stream: MediaStream | null = null, stopped = false, timer = 0
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return }
        const v = video.current!
        v.srcObject = stream
        await v.play().catch(() => {})
        setStatus('scanning')
        const det = await getDetector()
        const tick = async () => {
          if (stopped) return
          if (v.readyState >= 2 && !busy.current) {
            try {
              const codes = await det.detect(v)
              const code = codes.find(c => c.rawValue)?.rawValue
              if (code && !stopped) { stream?.getTracks().forEach(t => t.stop()); navigator.vibrate?.(30); lookUp(code); return }
            } catch { /* try the next frame */ }
          }
          timer = window.setTimeout(tick, 200)
        }
        tick()
      } catch { if (!stopped) setStatus('nocamera') }
    })()
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()) }
  }, [found, round])
  if (found) return <AmountPage nav={nav} food={offPreview(found)} grams={100} button="Add" onSave={g => onPick(importOFF(found), g)} />
  return (
    <>
      <StackHead nav={nav} title="Scan barcode" />
      <SheetBody>
        {status !== 'nocamera'
          ? <video ref={video} class="scan-video" playsInline muted autoplay />
          : <div class="empty"><Icon name="camera" size={36} class="faint" /><p style="margin-top:10px">Camera not available. Allow the camera for this site in Safari settings, or type the number below.</p></div>}
        <p class="caption center" style="margin:10px 0 14px">
          {status === 'starting' ? 'Starting the camera…' : status === 'looking' ? 'Looking up the barcode…' : status === 'scanning' ? 'Point the camera at the barcode.' : ''}
        </p>
        <div class="hstack">
          <input class="field" inputMode="numeric" placeholder="Or type the barcode number" value={typed} onInput={e => setTyped((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
            onKeyDown={e => { if (e.key === 'Enter' && typed.length >= 6) lookUp(typed) }} />
          <button class="btn small" disabled={typed.length < 6 || status === 'looking'} onClick={() => lookUp(typed)}>Find</button>
        </div>
      </SheetBody>
    </>
  )
}
