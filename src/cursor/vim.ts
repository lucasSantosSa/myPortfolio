/**
 * The Vim easter egg: Normal-mode keys for the site cursor, with Neovim's status line and
 * command line at the bottom. The page is a file the visitor cannot write with 'modifiable'
 * off, so every edit answers exactly as Neovim does (recorded in a real Neovim, see
 * /mnt/project-files/portfolio/vim-easter-egg-research.md): E21 for changes, E45 for :w,
 * E212 for :w!. Motions move the cursor; :q quits back to the cursor's starting state.
 */
import { charRect, stepChar, stepLine } from './dom'
import * as m from './motions'
import { cursorStore, type CursorPos, type VimBar } from './state'

const E21 = "E21: Cannot make changes, 'modifiable' is off"
const E45 = "E45: 'readonly' option is set (add ! to override)"

/** Keys that change text: each answers E21 straight away. */
const EDIT_KEYS = new Set(['i', 'I', 'a', 'A', 'o', 'O', 's', 'S', 'C', 'D', 'x', 'X', 'p', 'P', 'J', 'u', 'U', '~', 'R', '&', '.'])
/** Keys that start Insert mode where the page can be written (the contact form) */
const INSERT_KEYS = new Set(['i', 'I', 'a', 'A', 'o', 'O', 's', 'S', 'C'])

/** Fields of the writable region, in order, leaving out hidden ones (like the honeypot). */
function fieldsOf(region: Element): HTMLInputElement[] {
  return [...region.querySelectorAll<HTMLInputElement>('input, textarea')].filter((f) => f.getClientRects().length && f.tabIndex !== -1)
}

/** The region the cursor is in that accepts Insert mode, if any. */
export const writableRegion = (pos: CursorPos | undefined) => pos?.node.parentElement?.closest('[data-nvim-insert]') ?? null

/**
 * Starts Insert mode in the contact form: the field whose label the cursor is on (or the
 * nearest one below it) gets the focus, `o` / `O` take the field below / above, and the
 * caret goes where the key says (I at the start, a/A/o/O at the end).
 */
function insertInto(pos: CursorPos, key: string): boolean {
  const region = writableRegion(pos)
  if (!region) return false
  const fields = fieldsOf(region)
  if (!fields.length) return false
  const label = pos.node.parentElement?.closest('label')
  let i = label?.htmlFor ? fields.findIndex((f) => f.id === label.htmlFor) : -1
  if (i < 0) {
    const y = charRect(pos)?.top ?? 0
    i = fields.findIndex((f) => f.getBoundingClientRect().bottom >= y)
    if (i < 0) i = fields.length - 1
  }
  if (key === 'o') i = Math.min(i + 1, fields.length - 1)
  if (key === 'O') i = Math.max(i - 1, 0)
  const field = fields[i]
  field.focus({ preventScroll: true })
  // keep the whole field in view above the Vim bar
  const r = field.getBoundingClientRect()
  const view = m.viewport()
  if (r.bottom > view.bottom - 16) window.scrollBy({ top: r.bottom - view.bottom + 48, behavior: 'instant' })
  else if (r.top < view.top + 16) window.scrollBy({ top: r.top - view.top - 48, behavior: 'instant' })
  const end = field.value.length
  if (key === 'I') field.setSelectionRange?.(0, 0)
  else if (key !== 'i') field.setSelectionRange?.(end, end)
  if (key === 'S' || key === 's' || key === 'C') {
    // s / S / C change text: in a field that means typing over it, so select what is there
    if (key === 'S' || key === 'C') field.select()
  }
  bar({ insert: true, message: undefined, error: false, aside: undefined, pending: undefined })
  return true
}

/** Leaves Insert mode (Esc in the form, or the field lost focus); the cursor returns to the field's label. */
export function leaveInsert(field?: Element | null) {
  const s = cursorStore.get()
  if (!s.vim?.insert) return
  bar({ insert: false })
  const label = field?.id ? document.querySelector(`label[for="${field.id}"]`) : null
  const text = label && document.createTreeWalker(label, NodeFilter.SHOW_TEXT).nextNode()
  if (text) cursorStore.dispatch({ type: 'move', pos: { node: text as Text, offset: 0 } })
}

/** Operators wait for a motion; then d/c/</>/=/! answer E21 and y yanks without a word. */
const OPERATORS = new Set(['d', 'c', 'y', '<', '>', '=', '!'])

interface Pending {
  count: string
  /** Keys typed so far for this command, shown on the right of the command line */
  keys: string
}

/** Vim's state between keys: what is typed so far, the remembered column, last f/t, search, marks. */
const vim = {
  pending: { count: '', keys: '' } as Pending,
  want: null as { x: number; from: CursorPos } | null,
  lastFind: null as { ch: string; dir: 1 | -1; till: boolean } | null,
  lastSearch: null as { pattern: string; dir: 1 | -1 } | null,
  marks: new Map<string, CursorPos>(),
  /** where the cursor was before the last jump, for `` and '' */
  jumpedFrom: null as CursorPos | null,
  recording: null as string | null,
}

/** The "file" the page is: named after the route, like ~/experience.html. */
export function fileName(pathname = location.pathname): string {
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '')
  const path = pathname.startsWith(base) ? pathname.slice(base.length) : pathname
  const name = path.replace(/^\/+|\/+$/g, '').replace(/\//g, '-')
  return `${name || 'index'}.html`
}

const bar = (b: VimBar | null, replace = false) => cursorStore.dispatch({ type: 'vim', bar: b, replace })
const say = (text: string, error = false) => bar({ message: [text], error, more: false, cmd: undefined, aside: undefined, pending: undefined })

function clearPending() {
  vim.pending = { count: '', keys: '' }
  if (cursorStore.get().vim?.pending) bar({ pending: undefined })
}
function showPending() {
  bar({ pending: vim.pending.count + vim.pending.keys })
}

/** Moves the cursor and keeps it in view; `jump` records it for `` like Vim's jumplist. */
function go(next: CursorPos | undefined, opts: { jump?: boolean; keepWant?: boolean } = {}) {
  const s = cursorStore.get()
  if (!next || !s.pos) return
  if (opts.jump) vim.jumpedFrom = s.pos
  if (!opts.keepWant) vim.want = null
  document.getSelection()?.removeAllRanges()
  cursorStore.dispatch({ type: 'move', pos: next })
  reveal(next)
}

/** Scrolls just enough to show the cursor between the header and the Vim bar (instantly, as editors do). */
export function reveal(pos: CursorPos, margin = 48) {
  const r = charRect(pos)
  if (!r || pos.node.parentElement?.closest('header')) return
  const { top, bottom } = m.viewport()
  if (r.top < top + margin) window.scrollBy({ top: r.top - top - margin, behavior: 'instant' })
  else if (r.bottom > bottom - margin) window.scrollBy({ top: r.bottom - bottom + margin, behavior: 'instant' })
}

/** Scrolls so the cursor's line sits at the top, middle or bottom of the window (zt, zz, zb). */
function scrollCursorTo(where: 'top' | 'middle' | 'bottom') {
  const pos = cursorStore.get().pos
  const r = pos && charRect(pos)
  if (!r) return
  const { top, bottom } = m.viewport()
  const target = where === 'top' ? top : where === 'bottom' ? bottom - r.height : (top + bottom - r.height) / 2
  window.scrollBy({ top: r.top - target, behavior: 'instant' })
}

/**
 * Ctrl-D/U/F/B/E/Y: scroll the page and keep the cursor on the same screen row (or the nearest
 * line still on screen), the way Vim moves the cursor along with the text.
 */
function scrollBy(px: number, cursor: 'row' | 'top' | 'bottom' | 'stay') {
  const pos = cursorStore.get().pos
  const r = pos && charRect(pos)
  if (!pos || !r) return
  const before = window.scrollY
  window.scrollBy({ top: px, behavior: 'instant' })
  const moved = window.scrollY - before
  const { top, bottom } = m.viewport()
  const x = vim.want?.x ?? (r.left + r.right) / 2
  let next: CursorPos | undefined
  if (cursor === 'top') next = m.windowLine('top')
  else if (cursor === 'bottom') next = m.windowLine('bottom')
  // the same screen row now shows other text; when the page cannot scroll that far the cursor moves the rest
  else if (cursor === 'row') next = m.lineAtY((r.top + r.bottom) / 2 + (px - moved), x)
  else {
    // Ctrl-E / Ctrl-Y: the cursor only moves when its line scrolls off the window
    const now = charRect(pos)
    if (now && now.top < top) next = m.lineAtY(top + now.height, x)
    else if (now && now.bottom > bottom) next = m.lineAtY(bottom - now.height, x)
  }
  if (next) {
    const keep = vim.want ?? { x, from: next }
    go(next, { keepWant: true })
    vim.want = { x: keep.x, from: cursorStore.get().pos! }
  }
}

/** `j` / `k` with Vim's remembered column. */
function lineMove(dir: 1 | -1, count: number) {
  let pos = cursorStore.get().pos
  if (!pos) return
  const r = charRect(pos)
  if (!r) return
  const x = vim.want && vim.want.from === pos ? vim.want.x : (r.left + r.right) / 2
  for (let i = 0; i < count; i++) {
    const next = stepLine(pos, dir, x)
    if (!next) break
    pos = next
  }
  go(pos, { keepWant: true })
  vim.want = { x, from: cursorStore.get().pos! }
}

function repeat(count: number, step: (p: CursorPos) => CursorPos | undefined, opts: { jump?: boolean } = {}) {
  let pos = cursorStore.get().pos
  if (!pos) return
  for (let i = 0; i < count; i++) {
    const next = step(pos)
    if (!next) break
    pos = next
  }
  go(pos, opts)
}

function search(pattern: string, dir: 1 | -1, shown: string) {
  const pos = cursorStore.get().pos
  if (!pos) return
  const hit = m.searchNext(pattern, pos, dir)
  if (!hit) return bar({ message: [`E486: Pattern not found: ${pattern}`], error: true, aside: undefined, cmd: undefined, hlsearch: pattern })
  go(hit.pos, { jump: true })
  const count = `[${hit.total > 99 && hit.index > 99 ? '>99' : hit.index}/${hit.total > 99 ? '>99' : hit.total}]`
  // a wrap shows Vim's notice in place of the pattern, as Neovim does
  const text = hit.wrapped ? (dir === 1 ? 'search hit BOTTOM, continuing at TOP' : 'search hit TOP, continuing at BOTTOM') : shown
  bar({ message: [text], error: hit.wrapped, aside: count, cmd: undefined, hlsearch: pattern })
}

/** Runs a `:` command line. */
function exCommand(line: string) {
  const cmd = line.trim()
  const quit = () => {
    clearPending()
    cursorStore.dispatch({ type: 'reset' })
  }
  if (/^(q|quit|qa|qall|quita|quitall|x|xit|xa|xall|exit|wqa?|wqall)!?$/.test(cmd) && !/^wq/.test(cmd)) return quit()
  if (/^(q|qa|quit|qall)!$/.test(cmd)) return quit()
  if (/^(w|write|wq|wqa|wall|wa|up|update|sav|saveas)(\s|$)/.test(cmd)) return say(E45, true)
  if (/^(w|write|wq|wqa|wall|wa|up|update)!/.test(cmd)) {
    return bar({ message: [`"${fileName()}"`, "E212: Can't open file for writing: permission denied"], error: true, more: true, cmd: undefined, aside: undefined })
  }
  // a command with nothing to report stays on the command line, as Neovim leaves it
  const echo = () => bar({ message: [`:${line}`], error: false, cmd: undefined, aside: undefined })
  if (/^(noh|nohl|nohlsearch)$/.test(cmd)) return bar({ hlsearch: undefined }), echo()
  if (/^\d+$/.test(cmd)) return go(m.gotoLine(Number(cmd)), { jump: true }), echo()
  if (cmd === '$') return go(m.gotoLine(Infinity), { jump: true }), echo()
  if (/^(s|substitute|d|delete|m|move|t|co|copy|j|join|norm|normal|g|global|v|vglobal|>|<)\b/.test(cmd) || /^%?s\//.test(cmd)) return say(E21, true)
  if (!cmd) return bar({ cmd: undefined })
  say(`E492: Not an editor command: ${cmd}`, true)
}

/** Typing on the command line (after `:`, `/` or `?`). */
function cmdlineKey(e: KeyboardEvent, cmd: string): boolean {
  const kind = cmd[0]
  const text = cmd.slice(1)
  if (e.key === 'Escape' || (e.key === 'c' && e.ctrlKey)) return bar({ cmd: undefined }), true
  if (e.key === 'Backspace') return bar(text ? { cmd: cmd.slice(0, -1) } : { cmd: undefined }), true
  if (e.key === 'u' && e.ctrlKey) return bar({ cmd: kind }), true
  if (e.key === 'Enter') {
    bar({ cmd: undefined })
    if (kind === ':') exCommand(text)
    else {
      const dir = kind === '/' ? 1 : -1
      const pattern = text || vim.lastSearch?.pattern
      if (!pattern) say('E35: No previous regular expression', true)
      else {
        vim.lastSearch = { pattern, dir }
        search(pattern, dir, kind + pattern)
      }
    }
    return true
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) return bar({ cmd: cmd + e.key }), true
  return true // other keys do nothing while typing a command
}

/**
 * Handles one key in Normal mode. Returns true when Vim used it (the caller then stops the
 * browser's default, so `/` and Ctrl-F do not open the browser's own find bar).
 */
export function vimKey(e: KeyboardEvent): boolean {
  const s = cursorStore.get()
  if (s.mode !== 'live' || !s.pos || e.metaKey) return false
  if (s.vim?.cmd !== undefined) return cmdlineKey(e, s.vim.cmd)

  const key = e.ctrlKey ? `C-${e.key.toLowerCase()}` : e.key
  if (key.length > 1 && !key.startsWith('C-') && !['Escape', 'Backspace', 'Enter'].includes(key)) return false
  if (e.altKey) return false
  // Ctrl keys (Ctrl-F, Ctrl-D...) stay the browser's until Vim is open, so find and bookmarks keep working
  if (key.startsWith('C-') && !s.vim) return false

  // after a message of several lines: Enter, Space or Esc just dismiss it, other keys go on to run
  if (s.vim?.more) {
    bar({ more: false, message: undefined, error: false })
    if (['Enter', ' ', 'Escape'].includes(key)) return true
  }

  const p = vim.pending
  const count = Math.max(1, Number(p.count) || 1)
  const hasCount = p.count !== ''

  // keys that wait for one more character
  if (p.keys) {
    const op = p.keys
    const done = () => clearPending()
    if (key === 'Escape') return done(), true
    if (/^[fFtT]$/.test(op.slice(-1)) && op.length >= 1) {
      const kind = op.slice(-1)
      const isOp = op.length > 1 // like df, ct: an operator with a find
      done()
      if (key.length !== 1) return true
      if (isOp) return op[0] === 'y' ? true : (say(E21, true), true)
      vim.lastFind = { ch: key, dir: kind === 'f' || kind === 't' ? 1 : -1, till: kind === 't' || kind === 'T' }
      repeat(1, (pos) => m.findInLine(pos, key, vim.lastFind!.dir, vim.lastFind!.till, count))
      return true
    }
    if (op === 'r') return done(), key.length === 1 && say(E21, true), true
    if (op === 'm') {
      done()
      if (/^[a-zA-Z]$/.test(key)) vim.marks.set(key, s.pos)
      return true
    }
    if (op === "'" || op === '`') {
      done()
      const target = key === "'" || key === '`' ? vim.jumpedFrom : vim.marks.get(key)
      if (!target || !target.node.isConnected) return say('E20: Mark not set', true), true
      go(op === "'" ? m.firstNonBlank(target) : target, { jump: true })
      return true
    }
    if (op === 'q') {
      done()
      if (/^[a-z0-9"]$/i.test(key)) {
        vim.recording = key
        bar({ message: [`recording @${key}`], error: false })
      }
      return true
    }
    if (op === 'Z') {
      done()
      if (key === 'Z' || key === 'Q') exCommand('q')
      return true
    }
    if (op === 'z') {
      done()
      if (key === 't' || key === 'Enter') scrollCursorTo('top')
      else if (key === 'z' || key === '.') scrollCursorTo('middle')
      else if (key === 'b' || key === '-') scrollCursorTo('bottom')
      return true
    }
    if (op === 'g' || /^[dcy<>=!]g$/.test(op)) {
      const isOp = op.length > 1
      done()
      if (isOp) return op[0] === 'y' ? true : (say(E21, true), true)
      if (key === 'g') go(m.gotoLine(hasCount ? count : 1), { jump: true })
      else if (key === 'e' || key === 'E') repeat(count, (pos) => m.wordEndBack(pos, key === 'E'))
      else if (key === '_') repeat(1, (pos) => m.lastNonBlank(pos))
      else if (key === '0') repeat(1, (pos) => m.lineStart(pos))
      else if (key === 'm') repeat(1, (pos) => m.lineOf(pos)[Math.floor(m.lineOf(pos).length / 2)]?.pos)
      else if (key === 'j' || key === 'k') lineMove(key === 'j' ? 1 : -1, count)
      else if (['J', 'p', 'P', 'i', 'I', 'u', 'U', '~', '?', 'q', 'w', 'r', 'R'].includes(key)) say(E21, true)
      else if (key === 'u' || key === 'U' || key === '~' || key === '?') say(E21, true)
      return true
    }
    if (OPERATORS.has(op[0])) {
      // operator waiting for its motion: a text object (i/a) or g, f, t take one more key
      if (op.length === 1 && (key === 'i' || key === 'a' || key === 'g' || /^[fFtT]$/.test(key))) {
        vim.pending = { ...p, keys: op + key }
        return showPending(), true
      }
      if (/^\d$/.test(key) && !(key === '0' && !p.count)) {
        vim.pending = { ...p, count: p.count + key }
        return showPending(), true
      }
      done()
      if (op[0] !== 'y') say(E21, true)
      return true
    }
    done()
  }

  // a count before the command
  if (/^[1-9]$/.test(key) || (key === '0' && p.count)) {
    vim.pending = { ...p, count: p.count + key }
    return showPending(), true
  }

  const open = () => {
    if (!cursorStore.get().vim) bar({}, true)
  }
  const after = () => clearPending()

  // keys that wait for another
  if ('fFtTrmqZzg\'`'.includes(key) && key.length === 1) {
    if (key === 'q' && vim.recording) {
      vim.recording = null
      bar({ message: undefined })
      return after(), open(), true
    }
    open()
    vim.pending = { ...p, keys: key }
    return showPending(), true
  }
  if (OPERATORS.has(key)) {
    open()
    vim.pending = { ...p, keys: key }
    return showPending(), true
  }
  if (EDIT_KEYS.has(key) || key === 'C-r') {
    open()
    after()
    // the contact form is the page's one writable part: there these keys start Insert mode
    if (INSERT_KEYS.has(key) && insertInto(s.pos, key)) return true
    return say(E21, true), true
  }

  const pos = s.pos
  const motion = (): boolean => {
    switch (key) {
      case 'h':
      case 'Backspace':
        repeat(count, (q) => (key === 'h' ? m.lineOf(q).findIndex((c) => c.pos.node === q.node && c.pos.offset === q.offset) > 0 : true) ? stepChar(q, -1) : undefined)
        return true
      case 'l':
      case ' ':
        repeat(count, (q) => {
          if (key === ' ') return stepChar(q, 1)
          const line = m.lineOf(q)
          const i = line.findIndex((c) => c.pos.node === q.node && c.pos.offset === q.offset)
          return line[i + 1]?.pos
        })
        return true
      case 'j':
      case 'C-n':
      case 'C-j':
        lineMove(1, count)
        return true
      case 'k':
      case 'C-p':
        lineMove(-1, count)
        return true
      case '+':
      case 'Enter':
      case 'C-m':
        lineMove(1, count)
        repeat(1, m.firstNonBlank)
        return true
      case '-':
        lineMove(-1, count)
        repeat(1, m.firstNonBlank)
        return true
      case 'w':
      case 'W':
        repeat(count, (q) => m.wordForward(q, key === 'W'))
        return true
      case 'b':
      case 'B':
        repeat(count, (q) => m.wordBack(q, key === 'B'))
        return true
      case 'e':
      case 'E':
        repeat(count, (q) => m.wordEnd(q, key === 'E'))
        return true
      case '0':
        repeat(1, m.lineStart)
        return true
      case '^':
      case '_':
        if (key === '_' && count > 1) lineMove(1, count - 1)
        repeat(1, m.firstNonBlank)
        return true
      case '$':
        if (count > 1) lineMove(1, count - 1)
        repeat(1, m.lineEnd)
        return true
      case '|': {
        const line = m.lineOf(pos)
        go(line[Math.min(count, line.length) - 1]?.pos)
        return true
      }
      case 'G':
        go(m.gotoLine(hasCount ? count : Infinity), { jump: true })
        return true
      case 'H':
        go(m.windowLine('top', count), { jump: true })
        return true
      case 'M':
        go(m.windowLine('middle'), { jump: true })
        return true
      case 'L':
        go(m.windowLine('bottom', count), { jump: true })
        return true
      case '}':
        repeat(count, (q) => m.paragraph(q, 1), { jump: true })
        return true
      case '{':
        repeat(count, (q) => m.paragraph(q, -1), { jump: true })
        return true
      case '%':
        go(m.matchPair(pos), { jump: true })
        return true
      case ';':
      case ',': {
        const f = vim.lastFind
        if (f) repeat(1, (q) => m.findInLine(q, f.ch, key === ';' ? f.dir : (-f.dir as 1 | -1), f.till, count, true))
        return true
      }
      case 'n':
      case 'N': {
        const last = vim.lastSearch
        if (!last) return say('E35: No previous regular expression', true), true
        const dir = (key === 'n' ? last.dir : -last.dir) as 1 | -1
        search(last.pattern, dir, (dir === 1 ? '/' : '?') + last.pattern)
        return true
      }
      case '*':
      case '#': {
        const word = m.keywordAt(pos)
        if (!word) return say('E348: No string under cursor', true), true
        const pattern = `\\<${word}\\>`
        const dir = key === '*' ? 1 : -1
        vim.lastSearch = { pattern, dir }
        search(pattern, dir, (dir === 1 ? '/' : '?') + pattern)
        return true
      }
      case 'C-d':
        scrollBy(Math.round(window.innerHeight / 2), 'row')
        return true
      case 'C-u':
        scrollBy(-Math.round(window.innerHeight / 2), 'row')
        return true
      case 'C-f':
        scrollBy(window.innerHeight - 80, 'top')
        return true
      case 'C-b':
        scrollBy(-(window.innerHeight - 80), 'bottom')
        return true
      case 'C-e':
        scrollBy(24 * count, 'stay')
        return true
      case 'C-y':
        scrollBy(-24 * count, 'stay')
        return true
      case 'C-g': {
        const total = m.lineCount()
        const line = m.lineNumber(pos)
        say(`"${fileName()}" [readonly] ${total} lines --${Math.floor((line * 100) / Math.max(total, 1))}%--`)
        return true
      }
      case ':':
      case '/':
      case '?':
        bar({ cmd: key, message: undefined, error: false, aside: undefined })
        return true
      case 'Escape':
        return true
    }
    return false
  }

  // the first Vim key opens the bar; plain Enter only acts once it is open
  if (key === 'Enter' && !s.vim) return false
  if (key === ' ' && !s.vim) return false
  if (key === 'Backspace' && !s.vim) return false
  if (key === 'Escape' && !s.vim) return false
  const before = cursorStore.get().vim
  open()
  after()
  if (motion()) return true
  // not a Vim key after all: leave the bar as it was
  if (!before) bar(null)
  return false
}

/** Forgets the remembered column, e.g. after a click or an arrow key moved the cursor. */
export function vimForgetColumn() {
  vim.want = null
}
