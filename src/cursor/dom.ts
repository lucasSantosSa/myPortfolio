import type { CursorPos } from './state'

/** Elements whose text the cursor never lands on: controls, form fields and the cursor itself. */
/** Also screen-reader-only text (the skip link), which has boxes but nothing visible. */
const SKIP = 'input, textarea, select, [contenteditable], [data-nvim-skip], script, style, svg, .sr-only'

export function usable(node: Node | null): node is Text {
  if (!node || node.nodeType !== Node.TEXT_NODE) return false
  const text = node as Text
  const parent = text.parentElement
  // whitespace-only text is markup formatting, except where it is marked as real spaces
  if (!text.data.trim() && !parent?.hasAttribute('data-nvim-text')) return false
  return !!parent && !parent.closest(SKIP)
}

/** Screen box of one character, or undefined when it has no visible box. */
export function charRect(pos: CursorPos): DOMRect | undefined {
  const { node, offset } = pos
  if (!node.isConnected || offset < 0 || offset >= node.data.length) return undefined
  const range = document.createRange()
  range.setStart(node, offset)
  range.setEnd(node, offset + 1)
  const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
  return rects.at(-1)
}

/** Text boundary under a screen point, using whichever API the browser has. */
function boundaryAt(x: number, y: number): { node: Node; offset: number } | undefined {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y)
    return p ? { node: p.offsetNode, offset: p.offset } : undefined
  }
  const r = doc.caretRangeFromPoint?.(x, y)
  return r ? { node: r.startContainer, offset: r.startOffset } : undefined
}

/** The character under a screen point, if the point is really on text. */
export function charAt(x: number, y: number): CursorPos | undefined {
  const b = boundaryAt(x, y)
  if (!b || !usable(b.node)) return undefined
  const node = b.node
  // the API gives the gap nearest the point; pick the character on either side that contains it
  for (const offset of [b.offset, b.offset - 1]) {
    const r = charRect({ node, offset })
    if (r && x >= r.left - 0.5 && x <= r.right + 0.5 && y >= r.top - 2 && y <= r.bottom + 2) return { node, offset }
  }
  return undefined
}

/**
 * The character the cursor sits on for a selection: in visual mode it is the last character
 * reached, so going forward it is the one before the focus point.
 */
export function selectionHead(sel: Selection): CursorPos | undefined {
  const { focusNode, focusOffset, anchorNode, anchorOffset } = sel
  if (!focusNode || !usable(focusNode)) return lastCharIn(sel.getRangeAt(0))
  const forward = anchorNode === focusNode ? anchorOffset <= focusOffset : !!(anchorNode && anchorNode.compareDocumentPosition(focusNode) & Node.DOCUMENT_POSITION_FOLLOWING)
  const offset = forward ? focusOffset - 1 : focusOffset
  const clamped = Math.max(0, Math.min(offset, focusNode.data.length - 1))
  return { node: focusNode, offset: clamped }
}

function lastCharIn(range: Range): CursorPos | undefined {
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT)
  let last: Text | undefined
  for (let n = walker.currentNode; n; n = walker.nextNode() as Node) {
    if (usable(n) && range.intersectsNode(n)) last = n
  }
  return last ? { node: last, offset: last.data.length - 1 } : undefined
}

/** First visible character in an element: where the cursor lands on a new page, like a fresh buffer. */
export function firstCharIn(root: Element | null): CursorPos | undefined {
  if (!root) return undefined
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!usable(n)) continue
    const text = n as Text
    const offset = text.data.search(/\S/)
    if (charRect({ node: text, offset })) return { node: text, offset }
  }
  return undefined
}

export const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c)

/**
 * The word the cursor is on, as character offsets in its text node. Words are separated by
 * spaces, so on a space it is the whole run of spaces instead.
 */
export function wordAround(text: string, offset: number): { start: number; end: number } {
  const space = isSpace(text[offset])
  let start = offset
  let end = offset + 1
  while (start > 0 && isSpace(text[start - 1]) === space) start--
  while (end < text.length && isSpace(text[end]) === space) end++
  return { start, end }
}

/** Screen boxes of the word the cursor is on, one per line it covers. */
export function wordRects(pos: CursorPos): DOMRect[] {
  const { node, offset } = pos
  if (!node.isConnected || offset < 0 || offset >= node.data.length) return []
  const { start, end } = wordAround(node.data, offset)
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
}

/** Non-text elements a click selects whole, like a picture in a word processor. */
const OBJECT = 'img, svg, video, canvas, picture, iframe, [role="img"]'

/** The non-text object under a click, if any (the outermost svg, never the cursor's own drawing). */
export function objectAt(target: EventTarget | null): Element | undefined {
  let el = target instanceof Element ? target.closest(OBJECT) : null
  if (!el || el.closest('[data-nvim-skip]')) return undefined
  // a <picture> or nested svg: select the outer object, which is what the reader sees
  for (let up = el.parentElement?.closest(OBJECT); up; up = up.parentElement?.closest(OBJECT)) el = up
  // an object inside a card (marked data-nvim-card) selects the whole card, like a table holding a picture
  return el.closest('[data-nvim-card]') ?? el
}

// --- keyboard motions -----------------------------------------------------------------------

/** Every visible character from `pos` onwards (not including it), forward or backward in page order. */
export function* charsFrom(pos: CursorPos, dir: 1 | -1): Generator<{ pos: CursorPos; rect: DOMRect }> {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (usable(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  })
  walker.currentNode = pos.node
  let node: Text | null = pos.node
  let offset = pos.offset + dir
  while (node) {
    for (; offset >= 0 && offset < node.data.length; offset += dir) {
      const p = { node, offset }
      const rect = charRect(p)
      if (rect) yield { pos: p, rect }
    }
    node = (dir === 1 ? walker.nextNode() : walker.previousNode()) as Text | null
    if (node) offset = dir === 1 ? 0 : node.data.length - 1
  }
}

/** One character left or right (h / l), carrying on to the next or previous line at the ends. */
export function stepChar(pos: CursorPos, dir: 1 | -1): CursorPos | undefined {
  for (const c of charsFrom(pos, dir)) return c.pos
  return undefined
}

/**
 * One line up or down (k / j), landing on the character nearest the column `x` (screen
 * coordinates) the cursor wants to be in, like Vim's remembered column.
 */
export function stepLine(pos: CursorPos, dir: 1 | -1, x: number): CursorPos | undefined {
  const here = charRect(pos)
  if (!here) return undefined
  let line: { top: number; bottom: number } | undefined
  let best: { pos: CursorPos; dist: number } | undefined
  for (const { pos: p, rect } of charsFrom(pos, dir)) {
    const mid = (rect.top + rect.bottom) / 2
    if (!line) {
      // skip the rest of the current line, and anything beside it in another column. Judged by
      // the middle of each character, since tightly set titles have glyph boxes that overlap.
      const past = dir === 1 ? mid > here.bottom : mid < here.top
      if (!past) continue
      line = { top: rect.top, bottom: rect.bottom }
    } else if (mid < line.top || mid > line.bottom) {
      break // left the target line
    }
    const dist = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0
    if (!best || dist < best.dist) best = { pos: p, dist }
  }
  return best?.pos
}

/** A visible gap (layout spacing, like between nav links) between two characters, which splits words as a space does. */
export const gapBetween = (before: DOMRect, after: DOMRect) => Math.abs(after.left - before.right) > 3

export const onSameLine = (a: DOMRect, b: DOMRect) => {
  const mid = (a.top + a.bottom) / 2
  return mid >= b.top && mid <= b.bottom
}

/**
 * Ctrl+left / right: jump a whole word or run of spaces (the same units the word highlight
 * shows). Right lands on the start of the next one; left on the start of the current one, or of
 * the one before when already there. A line break also ends a word.
 */
export function stepWord(pos: CursorPos, dir: 1 | -1): CursorPos | undefined {
  let rect = charRect(pos)
  if (!rect) return undefined
  let space = isSpace(pos.node.data[pos.offset])
  if (dir === 1) {
    for (const c of charsFrom(pos, 1)) {
      if (isSpace(c.pos.node.data[c.pos.offset]) !== space || !onSameLine(c.rect, rect) || gapBetween(rect, c.rect)) return c.pos
      rect = c.rect
    }
    return undefined
  }
  let start = pos
  for (const c of charsFrom(pos, -1)) {
    const joined = isSpace(c.pos.node.data[c.pos.offset]) === space && onSameLine(c.rect, rect) && !gapBetween(c.rect, rect)
    if (!joined) {
      if (start !== pos) return start
      space = isSpace(c.pos.node.data[c.pos.offset])
    }
    start = c.pos
    rect = c.rect
  }
  return start !== pos ? start : undefined
}

/**
 * First letters of every word on the cursor's screen line, like the hints jump plugins
 * (quick-scope, leap) draw: each one is a spot a word motion can land on.
 */
export function lineWordStarts(pos: CursorPos): DOMRect[] {
  const line = lineOf(pos)
  const ch = (c: { pos: CursorPos }) => c.pos.node.data[c.pos.offset]
  return line
    .filter((c, i) => !isSpace(ch(c)) && (i === 0 || isSpace(ch(line[i - 1])) || gapBetween(line[i - 1].rect, c.rect)))
    .map((c) => c.rect)
}

/** Text in the site's sticky header, which stays on screen while the page scrolls under it. */
export const inStickyHeader = (node: Node) => !!node.parentElement?.closest('header')

/** Every visible character on the cursor's screen line, in order. */
export function lineOf(pos: CursorPos): { pos: CursorPos; rect: DOMRect }[] {
  const here = charRect(pos)
  if (!here) return []
  const line: { pos: CursorPos; rect: DOMRect }[] = []
  // the sticky header can overlap a scrolled line on screen; it is never the same line
  const top = inStickyHeader(pos.node)
  for (const c of charsFrom(pos, -1)) {
    if (!onSameLine(c.rect, here) || inStickyHeader(c.pos.node) !== top) break
    line.unshift(c)
  }
  line.push({ pos, rect: here })
  for (const c of charsFrom(pos, 1)) {
    if (!onSameLine(c.rect, here) || inStickyHeader(c.pos.node) !== top) break
    line.push(c)
  }
  return line
}

/** -1, 0 or 1 as `a` comes before, at or after `b` in page order. */
export function comparePos(a: CursorPos, b: CursorPos): number {
  if (a.node === b.node) return Math.sign(a.offset - b.offset)
  return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

/**
 * Ctrl+up / down: jump to the previous or next section title (the page's h1 and h2s), landing
 * on its first letter, like jumping between sections ([[ / ]]) in an editor.
 */
export function stepHeading(pos: CursorPos, dir: 1 | -1): CursorPos | undefined {
  const starts = [...document.querySelectorAll('#main h1, #main h2')]
    .map((h) => firstCharIn(h))
    .filter((p): p is CursorPos => !!p)
  if (dir === 1) return starts.find((p) => comparePos(p, pos) > 0)
  return starts.reverse().find((p) => comparePos(p, pos) < 0)
}
