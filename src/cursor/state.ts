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

export const initialCursor: CursorState = { mode: 'start', visual: false }

export function cursorReducer(state: CursorState, event: CursorEvent): CursorState {
  switch (event.type) {
    case 'click':
    case 'move':
      // a single click (or a key) is not enough to leave the starting state
      if (state.mode === 'start') return state
      return { ...state, pos: event.pos, visual: false, object: undefined }
    case 'select':
      if (event.collapsed || !event.pos) return state.visual ? { ...state, visual: false } : state
      // the first real selection unlocks the cursor
      return { mode: 'live', pos: event.pos, visual: true }
    case 'relocate':
      if (state.mode === 'start') return state
      return { ...state, pos: event.pos, visual: false, object: undefined }
    case 'reset':
      return state.mode === 'start' ? state : initialCursor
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
