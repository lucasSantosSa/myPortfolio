/**
 * A toy for the Vim easter egg: the page is read-only, but an Insert key (i, a, A...) lets the
 * visitor type into the text anyway. What they write sits in the page with an error squiggle
 * under it, like a diagnostic, and the edit never takes: after 2.5 seconds without a key, or
 * once 50 characters are in, it deletes itself on a ramp (slow first, then faster) and only
 * then shows the real E21. Typing again while it deletes stops the deletion and carries on
 * from what is left.
 *
 * The text goes into a span spliced into the page's text node; when the edit is gone the node
 * is joined back, so the page (and React's hold on its text nodes) ends up exactly as it was.
 */
import { charRect } from './dom'
import * as m from './motions'
import { cursorStore, type CursorPos } from './state'

const E21 = "E21: Cannot make changes, 'modifiable' is off"
/** Characters written before the edit gives up and deletes itself */
export const GHOST_MAX = 50
/** Quiet time after the last key before the deletion starts */
export const GHOST_IDLE_MS = 2500

/** How long the deletion of `n` characters takes: 2 s for a full edit, 1 s under 25, half a second under 5. */
export const deleteDuration = (n: number) => (n < 5 ? 500 : n < 25 ? 1000 : 2000)

/** Characters still standing `t` ms into deleting `n` of them: an ease-in ramp, slow first and fast at the end. */
export const remainingAt = (n: number, t: number) => {
  const f = Math.min(1, Math.max(0, t / deleteDuration(n)))
  return Math.round(n * (1 - f * f))
}

interface Ghost {
  head: Text
  tail: Text
  span: HTMLSpanElement
  text: Text
  /** Where the cursor goes back to when the edit is gone */
  home: CursorPos
  /** Where the block cursor sits while typing (a character that stays put) */
  rest: CursorPos
  idle: number
  frame: number
  unsubscribe: () => void
}

let ghost: Ghost | null = null

const setBar = (deleting: boolean, extra: Record<string, unknown> = {}) =>
  cursorStore.dispatch({ type: 'vim', bar: { ghost: { len: ghost?.text.data.length ?? 0, deleting }, ...extra } })

export const ghostActive = () => !!ghost

/** Where the edit goes in for each Insert key: before the cursor (i), after it (a), or at the screen line's start or end. */
function insertionPoint(pos: CursorPos, key: string): { node: Text; offset: number } {
  if (key === 'a') return { node: pos.node, offset: pos.offset + 1 }
  if (key === 'A' || key === 'o' || key === 'S' || key === 'C') {
    const end = m.lineEnd(pos) ?? pos
    return { node: end.node, offset: end.offset + 1 }
  }
  if (key === 'I' || key === 'O') return m.firstNonBlank(pos) ?? pos
  return pos // i, s
}

/** Starts the pretend edit at the cursor. Returns false when there is nowhere to put it. */
export function startGhost(pos: CursorPos, key: string): boolean {
  if (ghost || !pos.node.isConnected) return false
  const at = insertionPoint(pos, key)
  const head = at.node
  const tail = head.splitText(Math.min(at.offset, head.data.length))
  const span = document.createElement('span')
  span.className = 'nvim-ghost'
  span.setAttribute('data-nvim-skip', '')
  span.setAttribute('aria-hidden', 'true')
  const text = document.createTextNode('')
  span.append(text)
  tail.before(span)
  // the cursor waits on a character that stays where it is: the one after the edit, or the one before
  // (a space where the line wraps has no box, so it cannot hold the cursor)
  const candidates: CursorPos[] = [{ node: tail, offset: 0 }, { node: head, offset: head.data.length - 1 }, ...[...tail.data].map((_, i) => ({ node: tail, offset: i }))]
  const rest = candidates.find((c) => charRect(c))
  if (!rest) {
    head.data += tail.data
    tail.remove()
    span.remove()
    return false
  }
  ghost = {
    head,
    tail,
    span,
    text,
    // the split text node is whole again once the edit is gone, so the cursor's old spot is valid then
    home: pos,
    rest,
    idle: 0,
    frame: 0,
    unsubscribe: () => {},
  }
  document.getSelection()?.removeAllRanges()
  cursorStore.dispatch({ type: 'move', pos: rest })
  // a click elsewhere, the logo or a new page ends the edit on the spot
  ghost.unsubscribe = cursorStore.subscribe(() => {
    const s = cursorStore.get()
    if (ghost && (s.pos !== ghost.rest || !s.vim)) endGhost(false)
  })
  setBar(false, { message: undefined, error: false, pending: undefined, aside: undefined })
  return true
}

/** The insert-mode cursor: a thin bar (Neovim's `ver25`) just after the last character typed, in window coordinates. */
export function ghostCaret(): { left: number; top: number; width: number; height: number } | undefined {
  if (!ghost) return undefined
  const { text, head, tail } = ghost
  const after = text.data.length ? charRect({ node: text, offset: text.data.length - 1 }) : head.data.length ? charRect({ node: head, offset: head.data.length - 1 }) : undefined
  const before = !after && tail.data.length ? charRect({ node: tail, offset: 0 }) : undefined
  const r = after ?? before
  if (!r) return undefined
  const x = after ? r.right : r.left
  return { left: x, top: r.top, width: Math.max(2, Math.round(r.width * 0.25)), height: r.height }
}

function scheduleDelete() {
  if (!ghost) return
  window.clearTimeout(ghost.idle)
  ghost.idle = window.setTimeout(startDeleting, GHOST_IDLE_MS)
}

function startDeleting() {
  if (!ghost) return
  window.clearTimeout(ghost.idle)
  cancelAnimationFrame(ghost.frame)
  const n = ghost.text.data.length
  const written = ghost.text.data
  // only now does the edit admit it cannot be made
  setBar(true, { message: [E21], error: true })
  if (!n) return endGhost(true)
  const t0 = performance.now()
  const step = (now: number) => {
    if (!ghost) return
    const left = remainingAt(n, now - t0)
    if (ghost.text.data.length !== left) {
      ghost.text.data = written.slice(0, left)
      setBar(true)
    }
    if (left > 0) ghost.frame = requestAnimationFrame(step)
    else endGhost(true)
  }
  ghost.frame = requestAnimationFrame(step)
}

const deleting = () => !!cursorStore.get().vim?.ghost?.deleting

/** Puts the page's text back as it was and returns to Normal mode. */
function endGhost(keepMessage: boolean) {
  const g = ghost
  if (!g) return
  ghost = null
  g.unsubscribe()
  window.clearTimeout(g.idle)
  cancelAnimationFrame(g.frame)
  g.span.remove()
  if (g.head.isConnected && g.tail.isConnected) {
    g.head.data += g.tail.data
    g.tail.remove()
  }
  const s = cursorStore.get()
  if (!s.vim) return
  cursorStore.dispatch({ type: 'vim', bar: keepMessage ? { ghost: undefined } : { ghost: undefined, message: [E21], error: true } })
  if (s.pos === g.rest && g.home.node.isConnected) cursorStore.dispatch({ type: 'move', pos: g.home })
}

/** Keys while the pretend edit is on. Returns true when it used the key. */
export function ghostKey(e: KeyboardEvent): boolean {
  if (!ghost || e.metaKey) return false
  const { key } = e
  if (key === 'Escape' || (e.ctrlKey && key.toLowerCase() === 'c')) {
    // leaving Insert mode is giving up on the edit: it deletes itself now
    if (!deleting()) startDeleting()
    return true
  }
  const typing = !e.ctrlKey && !e.altKey && (key.length === 1 || key === 'Backspace')
  if (!typing) return key.length === 1 || ['Enter', 'Tab', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)
  // typing again while it deletes stops the deletion and carries on from what is left
  if (deleting()) {
    cancelAnimationFrame(ghost.frame)
    setBar(false, { message: undefined, error: false })
  }
  if (key === 'Backspace') ghost.text.data = ghost.text.data.slice(0, -1)
  else ghost.text.data += key
  setBar(false)
  if (ghost.text.data.length >= GHOST_MAX) startDeleting()
  else scheduleDelete()
  return true
}
