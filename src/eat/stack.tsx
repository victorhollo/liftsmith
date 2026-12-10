// A sheet with its own back stack, for flows like search → product → amount.
import { JSX } from 'preact'
import { useState } from 'preact/hooks'
import { openSheet, SheetHead, Icon } from '../ui'
import { ComponentChildren } from 'preact'

export interface SheetNav { push: (p: Page) => void; pop: () => void; close: () => void; depth: number }
export type Page = (nav: SheetNav) => JSX.Element

export function openStack(root: Page, opts: { onClose?: () => void } = {}) {
  return openSheet(close => <StackHost root={root} close={close} />, { full: true, onClose: opts.onClose })
}

function PageView({ page, nav }: { page: Page; nav: SheetNav }) { return page(nav) }

function StackHost({ root, close }: { root: Page; close: () => void }) {
  const [pages, setPages] = useState<Page[]>([root])
  const navFor = (i: number): SheetNav => ({
    push: p => setPages(ps => [...ps.slice(0, i + 1), p]),
    pop: () => (i === 0 ? close() : setPages(ps => ps.slice(0, i))),
    close,
    depth: i,
  })
  // Lower pages stay mounted (hidden) so a search keeps its text when you come back.
  return <>{pages.map((p, i) => (
    <div class="stack-page" style={i === pages.length - 1 ? undefined : 'display:none'}>
      <PageView page={p} nav={navFor(i)} />
    </div>
  ))}</>
}

/** Header with Back (or Close on the first page). */
export function StackHead({ nav, title, right, closeLabel = 'Close' }: { nav: SheetNav; title?: ComponentChildren; right?: ComponentChildren; closeLabel?: string }) {
  return (
    <SheetHead title={title}
      left={nav.depth > 0
        ? <button class="navbtn" onClick={nav.pop}><Icon name="chevronLeft" size={22} />Back</button>
        : <button class="navbtn" onClick={nav.close}>{closeLabel}</button>}
      right={right} />
  )
}
