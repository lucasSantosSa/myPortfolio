/**
 * Vim motions over the page's visible text. The page is treated as a read-only buffer whose
 * lines are the screen lines (as if every motion were its `g` version), words follow Vim's
 * rules (letters/digits/_ vs punctuation vs blanks), and layout gaps count as blanks.
 */
import type { CursorPos } from './state'
import { charRect, charsFrom, comparePos, gapBetween, inStickyHeader, isSpace, lineOf, onSameLine, usable } from './dom'

export { lineOf }

type Char = { pos: CursorPos; rect: DOMRect }

const charOf = (p: CursorPos) => p.node.data[p.offset]
const samePos = (a: CursorPos, b: CursorPos) => a.node === b.node && a.offset === b.offset

/** Vim character classes: 0 blank, 1 word character, 2 other (punctuation). WORDs only know blank or not. */
function cls(p: CursorPos, big: boolean): number {
  const c = charOf(p)
  if (isSpace(c)) return 0
  if (big) return 1
  return /[\p{L}\p{N}_]/u.test(c) ? 1 : 2
}

/** Two characters next to each other on screen: same line, no layout gap between them. */
const joined = (before: DOMRect, after: DOMRect) => onSameLine(after, before) && !gapBetween(before, after)

// --- words -------------------------------------------------------------------------------------

/** `w` / `W`: start of the next word. */
export function wordForward(pos: CursorPos, big: boolean): CursorPos | undefined {
  const k0 = cls(pos, big)
  let prev = charRect(pos)
  if (!prev) return undefined
  let broke = false
  let last: CursorPos | undefined
  for (const c of charsFrom(pos, 1)) {
    const k = cls(c.pos, big)
    if (!joined(prev, c.rect)) broke = true
    prev = c.rect
    last = c.pos
    if (k === 0) {
      broke = true
      continue
    }
    if (broke || k !== k0) return c.pos
  }
  return last // at the end of the buffer `w` stops on the last character
}

/** `e` / `E`: end of this word, or of the next one when already at an end. */
export function wordEnd(pos: CursorPos, big: boolean): CursorPos | undefined {
  const it = charsFrom(pos, 1)
  let c = it.next().value as Char | undefined
  while (c && cls(c.pos, big) === 0) c = it.next().value as Char | undefined
  if (!c) return undefined
  const k = cls(c.pos, big)
  let last = c
  for (const n of it) {
    if (cls(n.pos, big) !== k || !joined(last.rect, n.rect)) break
    last = n
  }
  return last.pos
}

/** `b` / `B`: start of this word, or of the previous one when already at a start. */
export function wordBack(pos: CursorPos, big: boolean): CursorPos | undefined {
  const it = charsFrom(pos, -1)
  let c = it.next().value as Char | undefined
  while (c && cls(c.pos, big) === 0) c = it.next().value as Char | undefined
  if (!c) return undefined
  const k = cls(c.pos, big)
  let first = c
  for (const n of it) {
    if (cls(n.pos, big) !== k || !joined(n.rect, first.rect)) break
    first = n
  }
  return first.pos
}

/** `ge` / `gE`: end of the previous word. */
export function wordEndBack(pos: CursorPos, big: boolean): CursorPos | undefined {
  const k0 = cls(pos, big)
  let next = charRect(pos)
  if (!next) return undefined
  let inWord = k0 !== 0
  for (const c of charsFrom(pos, -1)) {
    const j = joined(c.rect, next)
    next = c.rect
    const k = cls(c.pos, big)
    if (inWord && k === k0 && j) continue
    inWord = false
    if (k !== 0) return c.pos
  }
  return undefined
}

// --- within the line ---------------------------------------------------------------------------

/** `0`: first character of the line. */
export const lineStart = (pos: CursorPos) => lineOf(pos)[0]?.pos

/** `^`: first non-blank character of the line. */
export const firstNonBlank = (pos: CursorPos) => {
  const line = lineOf(pos)
  return (line.find((c) => !isSpace(charOf(c.pos))) ?? line[0])?.pos
}

/** `$` (with a count, that many lines down): last character of the line. */
export const lineEnd = (pos: CursorPos) => lineOf(pos).at(-1)?.pos

/** `g_`: last non-blank character of the line. */
export const lastNonBlank = (pos: CursorPos) => {
  const line = lineOf(pos)
  return ([...line].reverse().find((c) => !isSpace(charOf(c.pos))) ?? line.at(-1))?.pos
}

/** Column of the cursor on its line, from 1, for the ruler. */
export function column(pos: CursorPos): number {
  return lineOf(pos).findIndex((c) => samePos(c.pos, pos)) + 1
}

/** `f` `F` `t` `T`: the `count`-th `ch` on the line, or just before/after it for t/T. */
export function findInLine(pos: CursorPos, ch: string, dir: 1 | -1, till: boolean, count: number, repeat = false): CursorPos | undefined {
  const line = lineOf(pos)
  const i = line.findIndex((c) => samePos(c.pos, pos))
  // repeating a t/T with ; skips the match right next to the cursor, as Vim's cpo does by default
  let j = i + dir * (till && repeat ? 2 : 1)
  let left = count
  for (; j >= 0 && j < line.length; j += dir) {
    if (charOf(line[j].pos) === ch && --left === 0) return line[till ? j - dir : j].pos
  }
  return undefined
}

// --- buffer lines ------------------------------------------------------------------------------

interface Line {
  node: Text
  top: number
  bottom: number
  header: boolean
}

/** Every text node with something on screen, in page order. */
function textNodes(): Text[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (usable(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  })
  const out: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text)
  return out
}

function rectsOf(node: Text, end = node.data.length): DOMRect[] {
  const range = document.createRange()
  range.setStart(node, 0)
  range.setEnd(node, end)
  return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
}

/**
 * The page's screen lines, top to bottom, measured a text node at a time (cheap enough to run
 * on every key). `upTo` stops at the cursor and returns its line number too.
 */
function lines(upTo?: CursorPos): { list: Line[]; at: number } {
  const list: Line[] = []
  let at = 0
  for (const node of textNodes()) {
    const header = inStickyHeader(node)
    const mine = upTo?.node === node
    for (const r of rectsOf(node, mine ? upTo.offset + 1 : undefined)) {
      const last = list.at(-1)
      if (last && last.header === header && onSameLine(r, { top: last.top, bottom: last.bottom } as DOMRect)) continue
      list.push({ node, top: r.top, bottom: r.bottom, header })
    }
    if (mine) {
      at = list.length
      if (upTo) return { list, at }
    }
  }
  return { list, at }
}

/** Line number of the cursor, from 1. */
export const lineNumber = (pos: CursorPos) => lines(pos).at

/** How many lines the page has. */
export const lineCount = () => lines().list.length

/** First non-blank character of line `n` (1-based, clamped), or the character nearest column `x`. */
export function gotoLine(n: number, x?: number): CursorPos | undefined {
  const { list } = lines()
  const line = list[Math.max(0, Math.min(n, list.length) - 1)]
  if (!line) return undefined
  return onLine(line, x)
}

function onLine(line: Line, x?: number): CursorPos | undefined {
  const box = { top: line.top, bottom: line.bottom } as DOMRect
  for (let offset = 0; offset < line.node.data.length; offset++) {
    const p = { node: line.node, offset }
    const r = charRect(p)
    if (!r || !onSameLine(r, box)) continue
    // found the line's first piece; take the whole line from there
    const all = lineOf(p)
    if (x === undefined) return (all.find((c) => !isSpace(charOf(c.pos))) ?? all[0])?.pos
    let best = all[0]
    let dist = Infinity
    for (const c of all) {
      const d = x < c.rect.left ? c.rect.left - x : x > c.rect.right ? x - c.rect.right : 0
      if (d < dist) {
        dist = d
        best = c
      }
    }
    return best?.pos
  }
  return undefined
}

/** The window's text area: below the sticky header, above the Vim bar. */
export function viewport(): { top: number; bottom: number } {
  const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
  const bar = document.querySelector('.nvim-bar')?.getBoundingClientRect().top ?? window.innerHeight
  return { top, bottom: Math.min(bar, window.innerHeight) }
}

/** `H` `M` `L`: a line at the top, middle or bottom of the window (`count` lines in from the edge for H/L). */
export function windowLine(where: 'top' | 'middle' | 'bottom', count = 1): CursorPos | undefined {
  const { top, bottom } = viewport()
  const visible = lines().list.filter((l) => !l.header && l.top >= top - 1 && l.bottom <= bottom + 1)
  if (!visible.length) return undefined
  const i = where === 'top' ? count - 1 : where === 'bottom' ? visible.length - count : Math.floor((visible.length - 1) / 2)
  return onLine(visible[Math.max(0, Math.min(i, visible.length - 1))])
}

/** The line nearest screen height `y` (page lines only), at column `x`. */
export function lineAtY(y: number, x: number): CursorPos | undefined {
  const list = lines().list.filter((l) => !l.header)
  let best: Line | undefined
  let dist = Infinity
  for (const l of list) {
    const d = Math.abs((l.top + l.bottom) / 2 - y)
    if (d < dist) {
      dist = d
      best = l
    }
  }
  return best && onLine(best, x)
}

// --- paragraphs and brackets -------------------------------------------------------------------

/** The block element a character sits in (paragraph, heading, list item, cell). */
function blockOf(node: Node): Element | null {
  for (let el = node.parentElement; el; el = el.parentElement) {
    const d = getComputedStyle(el).display
    if (!d.startsWith('inline') && d !== 'contents') return el
  }
  return null
}

/**
 * `}` / `{`: the next or previous paragraph. A web page has no blank lines between paragraphs,
 * so these land on the first character of the next block, or the start of this one.
 */
export function paragraph(pos: CursorPos, dir: 1 | -1): CursorPos | undefined {
  let block = blockOf(pos.node)
  if (dir === 1) {
    for (const c of charsFrom(pos, 1)) {
      if (blockOf(c.pos.node) !== block && !isSpace(charOf(c.pos))) return c.pos
    }
    return undefined
  }
  let start = pos
  for (const c of charsFrom(pos, -1)) {
    const b = blockOf(c.pos.node)
    if (b !== block) {
      if (!samePos(start, pos)) return start
      block = b
    }
    if (!isSpace(charOf(c.pos))) start = c.pos
  }
  return samePos(start, pos) ? undefined : start
}

const PAIRS: Record<string, [string, string, 1 | -1]> = {
  '(': ['(', ')', 1],
  '[': ['[', ']', 1],
  '{': ['{', '}', 1],
  ')': ['(', ')', -1],
  ']': ['[', ']', -1],
  '}': ['{', '}', -1],
}

/** `%`: the bracket matching the one under (or next on the line after) the cursor. */
export function matchPair(pos: CursorPos): CursorPos | undefined {
  const line = lineOf(pos)
  const from = line.findIndex((c) => samePos(c.pos, pos))
  const start = line.slice(from).find((c) => PAIRS[charOf(c.pos)])
  if (!start) return undefined
  const [open, close, dir] = PAIRS[charOf(start.pos)]
  let depth = 0
  for (const c of charsFrom(start.pos, dir)) {
    const ch = charOf(c.pos)
    if (ch === (dir === 1 ? open : close)) depth++
    else if (ch === (dir === 1 ? close : open)) {
      if (depth === 0) return c.pos
      depth--
    }
  }
  return undefined
}

// --- search ------------------------------------------------------------------------------------

/** Vim's default ("magic") pattern syntax turned into a JavaScript regex. Case sensitive, as by default. */
export function vimPattern(pattern: string): RegExp | undefined {
  let out = ''
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]
    if (c === '\\' && i + 1 < pattern.length) {
      const n = pattern[++i]
      if (n === '<' || n === '>') out += '\\b'
      else if ('(|)+?={}'.includes(n)) out += n === '=' ? '?' : n
      else out += '\\' + n
    } else if ('(|)+?{}'.includes(c)) out += '\\' + c
    else out += c
  }
  try {
    return new RegExp(out, 'g')
  } catch {
    return undefined
  }
}

/** All matches of a pattern in the page's visible text, in page order. */
export function searchAll(pattern: string): { start: CursorPos; end: CursorPos }[] {
  const re = vimPattern(pattern)
  if (!re || !pattern) return []
  const nodes = textNodes().filter((n) => rectsOf(n).length)
  let text = ''
  const starts: number[] = []
  for (const n of nodes) {
    starts.push(text.length)
    text += n.data
  }
  const at = (i: number): CursorPos => {
    let k = 0
    while (k + 1 < starts.length && starts[k + 1] <= i) k++
    return { node: nodes[k], offset: i - starts[k] }
  }
  const out: { start: CursorPos; end: CursorPos }[] = []
  for (const m of text.matchAll(re)) {
    if (!m[0].length) continue
    out.push({ start: at(m.index), end: at(m.index + m[0].length - 1) })
    if (out.length > 999) break
  }
  return out
}

/** The next match after (or before) the cursor, wrapping around the page like 'wrapscan'. */
export function searchNext(pattern: string, pos: CursorPos, dir: 1 | -1): { pos: CursorPos; index: number; total: number; wrapped: boolean } | undefined {
  const all = searchAll(pattern)
  if (!all.length) return undefined
  let i = dir === 1 ? all.findIndex((m) => comparePos(m.start, pos) > 0) : findLastIndex(all, (m) => comparePos(m.start, pos) < 0)
  let wrapped = false
  if (i < 0) {
    i = dir === 1 ? 0 : all.length - 1
    wrapped = true
  }
  return { pos: all[i].start, index: i + 1, total: all.length, wrapped }
}

function findLastIndex<T>(list: T[], test: (t: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) return i
  return -1
}

/** Screen boxes of every match, for 'hlsearch'. */
export function matchRects(pattern: string): DOMRect[] {
  // matches in the sticky header are left unmarked: their boxes move with the window, not the page
  return searchAll(pattern).filter(({ start }) => !inStickyHeader(start.node)).flatMap(({ start, end }) => {
    const range = document.createRange()
    range.setStart(start.node, start.offset)
    range.setEnd(end.node, end.offset + 1)
    return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
  })
}

/** The keyword under or after the cursor on its line, for `*` and `#`. */
export function keywordAt(pos: CursorPos): string | undefined {
  const line = lineOf(pos)
  let i = line.findIndex((c) => samePos(c.pos, pos))
  while (i < line.length && cls(line[i].pos, false) !== 1) i++
  if (i >= line.length) return undefined
  let s = i
  while (s > 0 && cls(line[s - 1].pos, false) === 1 && joined(line[s - 1].rect, line[s].rect)) s--
  let e = i
  while (e + 1 < line.length && cls(line[e + 1].pos, false) === 1 && joined(line[e].rect, line[e + 1].rect)) e++
  return line
    .slice(s, e + 1)
    .map((c) => charOf(c.pos))
    .join('')
}

/**
 * `iw` / `aw` (and `iW` / `aW`) in Visual mode: the word or run of blanks under the cursor;
 * `a` adds the blanks after it (or before it, when there are none after), as Vim does.
 */
export function wordObject(pos: CursorPos, big: boolean, around: boolean): { start: CursorPos; end: CursorPos } | undefined {
  const line = lineOf(pos)
  const i = line.findIndex((c) => samePos(c.pos, pos))
  if (i < 0) return undefined
  const k = cls(pos, big)
  const run = (from: number, kind: number, dir: 1 | -1) => {
    let j = from
    while (line[j + dir] && cls(line[j + dir].pos, big) === kind && joined(dir === 1 ? line[j].rect : line[j + dir].rect, dir === 1 ? line[j + dir].rect : line[j].rect)) j += dir
    return j
  }
  let s = run(i, k, -1)
  let e = run(i, k, 1)
  if (around) {
    const next = line[e + 1]
    if (k !== 0 && next && cls(next.pos, big) === 0) e = run(e + 1, 0, 1)
    else if (k === 0 && next) e = run(e + 1, cls(next.pos, big), 1)
    else if (k !== 0 && line[s - 1] && cls(line[s - 1].pos, big) === 0) s = run(s - 1, 0, -1)
  }
  return { start: line[s].pos, end: line[e].pos }
}
