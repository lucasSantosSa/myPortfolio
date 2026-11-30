/**
 * The site-wide Neovim-style cursor, as a small state machine with no DOM in it, so later
 * vim motions (hjkl, w, b, ...) and tests can drive it the same way the mouse does.
 *
 * - `start`: the cursor blinks in the logo. Clicks do not move it.
 * - `live`: unlocked by the first text selection. A click puts the block on a character,
 *   and a selection puts it on the selection's moving end, like visual mode. A click on a
 *   non-text object (a photo, a chart) selects the whole object, as a word processor does.
 */

/** A spot in the page's text: a character inside a text node. */
export interface CursorPos {
  node: Text
  /** Index of the character the block sits on */
  offset: number
}

export type CursorMode = 'start' | 'live'

export interface CursorState {
  mode: CursorMode
  /** Where the block is; empty in `start` mode (it sits in the logo) */
  pos?: CursorPos
  /** True while text is selected, to draw the visual-mode look */
  visual: boolean
  /** A non-text element selected as a whole (image, chart, video); the text cursor hides meanwhile */
  object?: Element
  /** The Vim easter egg's bottom bar, open once a Vim key is pressed until `:q` */
  vim?: VimBar
}

/** What Neovim shows at the bottom of the window: the status line and the command line. */
export interface VimBar {
  /** Text being typed on the command line, with its `:`, `/` or `?`; the cursor sits there meanwhile */
  cmd?: string
  /** Message on the command line; several lines push the status line up, like Neovim */
  message?: string[]
  /** Red error text (E21, E45...) */
  error?: boolean
  /** Waiting for Enter, as after a message of several lines */
  more?: boolean
  /** Keys typed so far for an unfinished command (showcmd), like `d`, `2`, `gU` */
  pending?: string
  /** Shown on the right of the command line, like a search count `[2/5]` */
  aside?: string
  /** The last search pattern, whose matches stay highlighted ('hlsearch') until :noh */
  hlsearch?: string
  /** Insert mode in the contact form, the one part of the page that can be written */
  insert?: boolean
  /** Visual mode: where the selection started, and whether it takes whole lines (V) */
  visual?: { anchor: CursorPos; line: boolean }
  /** The pretend edit in the read-only page (ghost.ts): how much is typed, and whether it is deleting itself */
  ghost?: { len: number; deleting: boolean }
  /** The :help window is open, with its cursor on this line (from 0) */
  help?: number
}

export type CursorEvent =
  /** A plain click on a character (no drag) */
  | { type: 'click'; pos: CursorPos }
  /** The text selection changed; `pos` is its moving end, `collapsed` when nothing is selected */
  | { type: 'select'; pos?: CursorPos; collapsed: boolean }
  /** The page's text changed (e.g. a route change) and the current spot is gone */
  | { type: 'relocate'; pos?: CursorPos }
  /** A click on a non-text element selects it; no element (a click on empty space) deselects */
  | { type: 'object'; el?: Element }
  /** A keyboard motion (arrow keys) put the cursor on a new character */
  | { type: 'move'; pos: CursorPos }
  /** Back to the starting state, parked in the logo (the logo link does this) */
  | { type: 'reset' }
  /** Opens or updates the Vim bar (merged in); null closes it */
  | { type: 'vim'; bar: VimBar | null; replace?: boolean }

export const initialCursor: CursorState = { mode: 'start', visual: false }

export function cursorReducer(state: CursorState, event: CursorEvent): CursorState {
  switch (event.type) {
    case 'click':
    case 'move':
      // a single click (or a key) is not enough to leave the starting state
      if (state.mode === 'start') return state
      // a click ends Vim's Visual mode, as clicking does in Neovim
      if (event.type === 'click' && state.vim?.visual) return { ...state, pos: event.pos, visual: false, object: undefined, vim: { ...state.vim, visual: undefined, pending: undefined } }
      return { ...state, pos: event.pos, visual: false, object: undefined }
    case 'select':
      if (event.collapsed || !event.pos) return state.visual ? { ...state, visual: false } : state
      // the first real selection unlocks the cursor
      return { ...state, mode: 'live', pos: event.pos, visual: true, object: undefined }
    case 'relocate':
      if (state.mode === 'start') return state
      return { ...state, pos: event.pos, visual: false, object: undefined }
    case 'reset':
      return state.mode === 'start' ? state : initialCursor
    case 'vim':
      if (state.mode === 'start') return state
      if (!event.bar) return state.vim ? { ...state, vim: undefined } : state
      return { ...state, vim: event.replace ? event.bar : { ...state.vim, ...event.bar } }
    case 'object':
      if (state.mode === 'start' || state.object === event.el) return state
      return { ...state, object: event.el, visual: false }
  }
}

/** Tiny store so the cursor survives route changes (the layout stays mounted) but resets on reload. */
export function createCursorStore(initial: CursorState = initialCursor) {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    dispatch(event: CursorEvent) {
      const next = cursorReducer(state, event)
      if (next === state) return
      state = next
      listeners.forEach((l) => l())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const cursorStore = createCursorStore()
