/**
 * A toy for the Vim easter egg: the page is read-only, but an Insert key (i, a, A...) lets the
 * visitor edit it anyway: type (Enter breaks the line), and delete the page's own text with
 * Backspace and Delete. What they type sits in the page with an error squiggle under it, like
 * a diagnostic, and the edit never takes: after 2.5 seconds without a key, or once it is 50
 * characters big (typed or deleted, a new line counting as one), it undoes itself on a ramp
 * (slow first, then faster) and only then shows the real E21. Typing again while it undoes
 * itself stops that and carries on from what is left.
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
  /** The page's text before and after the edit (one text node split in two), and what they held */
  head: Text
  tail: Text
  headText: string
  tailText: string
  span: HTMLSpanElement
  /** What the visitor typed (newlines too) */
  text: Text
  /** Characters of the page's own text deleted before (Backspace) and after (Delete) the edit */
  cutBefore: number
  cutAfter: number
  /** Where the cursor goes back to when the edit is gone */
  home: CursorPos
  /** Where the block cursor sits meanwhile (a character with a box, so the cursor never loses its place) */
  rest: CursorPos
  idle: number
  frame: number
  unsubscribe: () => void
}

let ghost: Ghost | null = null

/** Size of the edit: every character typed (a new line counts as one) and every one deleted. */
export const editSize = (g: Pick<Ghost, 'cutBefore' | 'cutAfter'> & { typed: number }) => g.typed + g.cutBefore + g.cutAfter

const size = (g: Ghost) => editSize({ typed: g.text.data.length, cutBefore: g.cutBefore, cutAfter: g.cutAfter })

const setBar = (deleting: boolean, extra: Record<string, unknown> = {}) =>
  cursorStore.dispatch({ type: 'vim', bar: { ghost: { len: ghost ? size(ghost) : 0, deleting }, ...extra } })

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

/** Writes the edit's state into the page: the kept parts of the page's text and what was typed. */
function render(g: Ghost, typed: string, cutBefore: number, cutAfter: number) {
  g.cutBefore = cutBefore
  g.cutAfter = cutAfter
  if (g.head.data.length !== g.headText.length - cutBefore) g.head.data = g.headText.slice(0, g.headText.length - cutBefore)
  if (g.tail.data.length !== g.tailText.length - cutAfter) g.tail.data = g.tailText.slice(cutAfter)
  if (g.text.data !== typed) g.text.data = typed
}

/**
 * Keeps the cursor on a character that has a box: the one after the edit, else the one
 * before, else one typed (a space where a line wraps, or a deleted character, has none).
 */
function settle(g: Ghost): boolean {
  const { head, tail, text } = g
  const candidates: CursorPos[] = [
    { node: tail, offset: 0 },
    { node: head, offset: head.data.length - 1 },
    ...[...tail.data].map((_, i) => ({ node: tail, offset: i })),
    ...[...text.data].map((_, i) => ({ node: text, offset: text.data.length - 1 - i })),
  ]
  const ok = (c: CursorPos) => c.offset >= 0 && !!charRect(c)
  const rest = candidates.find(ok)
  if (!rest) return false
  if (rest.node === g.rest.node && rest.offset === g.rest.offset) return true
  g.rest = rest
  cursorStore.dispatch({ type: 'move', pos: rest })
  return true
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
  const g: Ghost = {
    head,
    tail,
    headText: head.data,
    tailText: tail.data,
    span,
    text,
    cutBefore: 0,
    cutAfter: 0,
    // the split text node is whole again once the edit is gone, so the cursor's old spot is valid then
    home: pos,
    rest: { node: text, offset: -1 },
    idle: 0,
    frame: 0,
    unsubscribe: () => {},
  }
  document.getSelection()?.removeAllRanges()
  if (!settle(g)) {
    restore(g)
    return false
  }
  ghost = g
  // a click elsewhere, the logo or a new page ends the edit on the spot
  g.unsubscribe = cursorStore.subscribe(() => {
    const s = cursorStore.get()
    if (ghost && (s.pos !== ghost.rest || !s.vim)) endGhost(false)
  })
  setBar(false, { message: undefined, error: false, pending: undefined, aside: undefined })
  return true
}

/** The insert-mode cursor: a thin bar (Neovim's `ver25`) where the next character goes, in window coordinates. */
export function ghostCaret(): { left: number; top: number; width: number; height: number } | undefined {
  if (!ghost) return undefined
  const { text, head, tail } = ghost
  const last = text.data.at(-1)
  // after a new line the caret starts the next line, on the left of what follows
  const after = last && last !== '\n' ? charRect({ node: text, offset: text.data.length - 1 }) : !last && head.data.length ? charRect({ node: head, offset: head.data.length - 1 }) : undefined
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

/**
 * Undoes the edit on the ramp, one character a step: first what was typed goes (from the
 * end), then the deleted page text comes back, the part before the edit and then the part after.
 */
function startDeleting() {
  const g = ghost
  if (!g) return
  window.clearTimeout(g.idle)
  cancelAnimationFrame(g.frame)
  const typed = g.text.data
  const { cutBefore, cutAfter } = g
  const n = typed.length + cutBefore + cutAfter
  // only now does the edit admit it cannot be made
  setBar(true, { message: [E21], error: true })
  if (!n) return endGhost(true)
  const t0 = performance.now()
  let shown = n
  const step = (now: number) => {
    if (ghost !== g) return
    const left = remainingAt(n, now - t0)
    if (left !== shown) {
      shown = left
      let k = n - left // steps undone so far
      const t = Math.max(0, typed.length - k)
      k = Math.max(0, k - typed.length)
      const b = Math.max(0, cutBefore - k)
      k = Math.max(0, k - cutBefore)
      render(g, typed.slice(0, t), b, Math.max(0, cutAfter - k))
      settle(g)
      setBar(true)
    }
    if (left > 0) g.frame = requestAnimationFrame(step)
    else endGhost(true)
  }
  g.frame = requestAnimationFrame(step)
}

const deleting = () => !!cursorStore.get().vim?.ghost?.deleting

/** Joins the split text node back with all its text, as the page had it. */
function restore(g: Ghost) {
  g.span.remove()
  if (g.head.isConnected && g.tail.isConnected) {
    g.head.data = g.headText + g.tailText
    g.tail.remove()
  }
}

/** Puts the page's text back as it was and returns to Normal mode. */
function endGhost(keepMessage: boolean) {
  const g = ghost
  if (!g) return
  ghost = null
  g.unsubscribe()
  window.clearTimeout(g.idle)
  cancelAnimationFrame(g.frame)
  restore(g)
  const s = cursorStore.get()
  if (!s.vim) return
  cursorStore.dispatch({ type: 'vim', bar: keepMessage ? { ghost: undefined } : { ghost: undefined, message: [E21], error: true } })
  if (s.pos === g.rest && g.home.node.isConnected) cursorStore.dispatch({ type: 'move', pos: g.home })
}

/** Keys while the pretend edit is on. Returns true when it used the key. */
export function ghostKey(e: KeyboardEvent): boolean {
  const g = ghost
  if (!g || e.metaKey) return false
  const { key } = e
  if (key === 'Escape' || (e.ctrlKey && key.toLowerCase() === 'c')) {
    // leaving Insert mode is giving up on the edit: it undoes itself now
    if (!deleting()) startDeleting()
    return true
  }
  const edits = key.length === 1 || ['Backspace', 'Delete', 'Enter'].includes(key)
  if (e.ctrlKey || e.altKey || !edits) return key.length === 1 || ['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)
  // typing again while it undoes itself stops that, and carries on from what is left
  if (deleting()) {
    cancelAnimationFrame(g.frame)
    setBar(false, { message: undefined, error: false })
  }
  const typed = g.text.data
  if (key === 'Backspace') {
    // what was typed goes first, then the page's own text before the edit
    if (typed) render(g, typed.slice(0, -1), g.cutBefore, g.cutAfter)
    else if (g.cutBefore < g.headText.length) render(g, typed, g.cutBefore + 1, g.cutAfter)
  } else if (key === 'Delete') {
    if (g.cutAfter < g.tailText.length) render(g, typed, g.cutBefore, g.cutAfter + 1)
  } else render(g, typed + (key === 'Enter' ? '\n' : key), g.cutBefore, g.cutAfter)
  settle(g)
  setBar(false)
  if (size(g) >= GHOST_MAX) startDeleting()
  else scheduleDelete()
  return true
}
