import type { CursorPos } from './state'

/** Elements whose text the cursor never lands on: controls, form fields and the cursor itself. */
const SKIP = 'input, textarea, select, button, [contenteditable], [data-nvim-skip], script, style, svg'

function usable(node: Node | null): node is Text {
  if (!node || node.nodeType !== Node.TEXT_NODE) return false
  const text = node as Text
  if (!text.data.trim()) return false
  const parent = text.parentElement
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

const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c)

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
