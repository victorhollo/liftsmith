// Settings: rest timer, weekly goal, the AI key, backups and how to install the app.
import { useState } from 'preact/hooks'
import { S, update, useStore, saveNow } from './model'
import { snapshot, parseBackup, restore, reportText } from './backup'
import { dayMonthYear, download, pickFile } from './util'
import { Icon, openSheet, SheetHead, SheetBody, Stepper, alertDialog, confirmDialog } from './ui'

export function openSettings() {
  openSheet(close => <Settings close={close} />, { full: true })
}

const restText = (s: number) => {
  const m = Math.floor(s / 60), r = s % 60
  return r === 0 ? `${m} min` : `${m}:${String(r).padStart(2, '0')} min`
}

function Settings({ close }: { close: () => void }) {
  useStore()
  const st = S.settings
  return (
    <>
      <SheetHead title="Settings" right={<button class="navbtn strong" onClick={close}>Done</button>} />
      <SheetBody>
        <div class="section-label">Rest timer</div>
        <div class="card">
          <div class="hstack">
            <b class="num grow" style="font-size:28px">{restText(st.restSeconds)}</b>
            <Stepper bare value={st.restSeconds} min={15} max={1200} step={15} onChange={v => update(s => { s.settings.restSeconds = v })} format={() => ''} />
          </div>
          <div class="hstack" style="margin-top:12px;gap:6px">
            {[60, 90, 120, 180, 300].map(sec => (
              <button class={'pill grow' + (st.restSeconds === sec ? ' on' : ' plain')} style="justify-content:center"
                onClick={() => update(s => { s.settings.restSeconds = sec })}>{sec % 60 === 0 ? `${sec / 60} min` : `${sec} s`}</button>
            ))}
          </div>
          <p class="caption" style="margin-top:10px">The timer beeps while Liftsmith is open. iPhones don't let web apps ring in the background, so keep the app on screen during rest.</p>
        </div>

        <div class="section-label">Weekly goal</div>
        <div class="card hstack">
          <b class="num grow" style="font-size:20px">{st.weeklyGoal} workout{st.weeklyGoal === 1 ? '' : 's'} a week</b>
          <Stepper bare value={st.weeklyGoal} min={1} max={7} onChange={v => update(s => { s.settings.weeklyGoal = v })} format={() => ''} />
        </div>

        <div class="section-label">AI</div>
        <div class="list">
          <button class="row" onClick={() => openAIKey()}>
            <Icon name="sparkles" class="olive" />
            <div class="grow"><div>AI food estimates</div><div class="caption">{st.groqKey ? 'Key saved' : 'Not set up'}</div></div>
            <Icon name="chevronRight" size={18} class="chev" />
          </button>
        </div>

        <BackupSection />

        <div class="section-label">Install</div>
        <div class="card small">
          <p>To open Liftsmith like an app: in <b>Safari</b> tap <b>Share</b> <Icon name="share" size={14} />, then <b>Add to Home Screen</b>. It works offline after the first visit.</p>
          <p class="caption" style="margin-top:8px">Your data lives only in this browser on this phone. Clearing Safari's website data deletes it, so make a backup now and then.</p>
        </div>
        <button class="btn" style="margin-top:8px" onClick={close}>Done</button>
      </SheetBody>
    </>
  )
}

export function BackupSection() {
  useStore()
  const [working, setWorking] = useState(false)
  const last = S.settings.lastBackup
  const backUp = async () => {
    setWorking(true)
    try {
      await saveNow()
      const file = await snapshot()
      const d = new Date()
      const name = `Liftsmith backup ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
      const blob = new Blob([JSON.stringify(file)], { type: 'application/json' })
      const asFile = new File([blob], name, { type: 'application/json' })
      let shared = false
      if (navigator.canShare?.({ files: [asFile] })) {
        try { await navigator.share({ files: [asFile], title: name }); shared = true } catch (e) {
          if ((e as Error).name === 'AbortError') { setWorking(false); return }
        }
      }
      if (!shared) download(name, blob)
      update(s => { s.settings.lastBackup = Date.now() })
    } catch (e) {
      alertDialog('Backup', `Couldn't make the backup: ${(e as Error).message}`)
    }
    setWorking(false)
  }
  const restoreFile = async () => {
    const f = await pickFile('application/json,.json')
    if (!f) return
    setWorking(true)
    try {
      const file = parseBackup(await f.text())
      const report = await restore(file)
      update(() => {})
      await saveNow()
      alertDialog('Backup', reportText(report))
    } catch {
      alertDialog('Backup', "That file doesn't look like a Liftsmith backup.")
    }
    setWorking(false)
  }
  return (
    <>
      <div class="section-label">Your data</div>
      <div class="hstack" style="gap:10px">
        <button class="btn secondary" disabled={working} onClick={backUp}><Icon name="upload" size={18} />{working ? 'Working…' : 'Back up'}</button>
        <button class="btn secondary" disabled={working} onClick={restoreFile}><Icon name="download" size={18} />Restore</button>
      </div>
      <p class="caption" style="margin:8px 4px 0">
        {last === 0
          ? 'Save a backup to Files or iCloud Drive now and then, so your history is safe even if the browser data is cleared. To move your data from the iPhone app: back up there, then tap Restore here and pick that file.'
          : `Last backup ${dayMonthYear(last)}. Restoring only adds what's missing.`}
      </p>
    </>
  )
}

// MARK: AI key

export function openAIKey(o: { intro?: string; sentNote?: string; onSaved?: () => void } = {}) {
  openSheet(close => <AIKeySheet close={close} {...o} />, { full: true })
}

function AIKeySheet({ close, intro, sentNote, onSaved }: { close: () => void; intro?: string; sentNote?: string; onSaved?: () => void }) {
  const [key, setKey] = useState('')
  const ok = key.trim().length >= 10
  const save = () => {
    if (!ok) return
    update(s => { s.settings.groqKey = key.trim() })
    close()
    onSaved?.()
  }
  return (
    <>
      <SheetHead title="AI food estimates" left={<button class="navbtn" onClick={close}>Cancel</button>}
        right={<button class="navbtn strong" disabled={!ok} style={ok ? '' : 'opacity:.4'} onClick={save}>Save</button>} />
      <SheetBody>
        <div class="card small vstack">
          <p>{intro ?? 'When a food is missing, the app can ask an AI for typical numbers. It is a free service from Groq and needs your own free account.'}</p>
          <p>1. Open console.groq.com and sign up (email or Google, no card).<br />2. Open API Keys, tap Create API Key and copy it.<br />3. Paste it below.</p>
          <a class="link" href="https://console.groq.com/keys" target="_blank" rel="noopener">Open console.groq.com</a>
        </div>
        <input class="field" type="password" autocomplete="off" autocapitalize="off" spellcheck={false} placeholder="Paste key here"
          value={key} onInput={e => setKey((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') save() }} />
        <p class="caption" style="margin:8px 4px 0">
          {sentNote ?? 'Only the name of the food is sent. The key stays in this browser on this phone and is never put in backups. Free services may keep or reuse what you send, so never type anything private.'}
        </p>
        {S.settings.groqKey && (
          <button class="btn danger" style="margin-top:18px" onClick={async () => {
            if (await confirmDialog({ title: 'Remove saved key?', ok: 'Remove', danger: true })) { update(s => { s.settings.groqKey = '' }); close() }
          }}>Remove saved key</button>
        )}
      </SheetBody>
    </>
  )
}
