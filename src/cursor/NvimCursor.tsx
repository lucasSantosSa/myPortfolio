import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { prefersReducedMotion } from '../components/motion'
import { charAt, charRect, firstCharIn, lineWordStarts, objectAt, selectionHead, stepChar, stepHeading, stepLine, stepWord, wordRects } from './dom'
import { boxCorners, planSmear, smearAt, type Box, type Point } from './smear'
import { column, lineNumber, matchRects } from './motions'
import { cursorStore } from './state'
import { HELP_FILE, HELP_LINES } from './help'
import { ghostActive, ghostCaret, ghostKey } from './ghost'
import { fileName, leaveInsert, reveal, vimKey, writableRegion } from './vim'

/** Clicks on these act normally and never move the cursor. */
const INTERACTIVE = 'a, button, input, textarea, select, label, summary, [role="button"], [role="tab"], [contenteditable]'
/** Keys that move the cursor: [axis, direction] */
const ARROWS: Record<string, ['char' | 'line', 1 | -1]> = {
  ArrowLeft: ['char', -1],
  ArrowRight: ['char', 1],
  ArrowUp: ['line', -1],
  ArrowDown: ['line', 1],
}
/** Space kept between the cursor and the window's edges (and the sticky header) when scrolling to it */
const SCROLL_MARGIN = 48
/** Editors keep the cursor solid while it moves and start blinking again after this pause. */
const BLINK_RESUME_MS = 530

/** Gap between a selected object and its frame; matches --nvim-object-pad in index.css */
const OBJECT_PAD = 8

/** Corner marks of a locked object: plain squares, not round sizing handles, so nothing invites a drag */
const CORNERS = ['nw', 'ne', 'se', 'sw'] as const

const finePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches

/**
 * Text in the sticky header stays put while the page scrolls, so the cursor drawn on it is
 * pinned to the window (position: fixed, window coordinates) instead of to the page.
 */
const inHeader = (pos: Parameters<typeof charRect>[0]) => !!pos.node.parentElement?.closest('header')

/** Scroll offset to add to window coordinates: none when pinned to the window. */
const offset = (pinned: boolean) => (pinned ? { x: 0, y: 0 } : { x: window.scrollX, y: window.scrollY })

/** Box of the character the cursor is on, in page coordinates (or window ones when pinned). */
function targetBox(pos: Parameters<typeof charRect>[0], pinned: boolean): Box | undefined {
  const r = charRect(pos)
  const o = offset(pinned)
  return r && { left: r.left + o.x, top: r.top + o.y, width: r.width, height: r.height }
}

/** Rects to page-coordinate boxes (or window ones when pinned), snapped to device pixels so thin lines stay sharp. */
function toPage(rects: DOMRect[], pinned = false): Box[] {
  const dpr = window.devicePixelRatio || 1
  const snap = (v: number) => Math.round(v * dpr) / dpr
  const o = offset(pinned)
  return rects.map((r) => {
    const left = snap(r.left + o.x)
    const top = snap(r.top + o.y)
    return { left, top, width: snap(r.right + o.x) - left, height: snap(r.bottom + o.y) - top }
  })
}

/**
 * Site-wide Neovim-style block cursor. Starts parked in the logo; the first text selection
 * unlocks it, and from then on clicks place it on a character and selections drag it along.
 * Drawn as an inverting overlay (like reverse video), so it never changes the page's text,
 * selection or copy/paste, and screen readers ignore it.
 */
export function NvimCursor() {
  const [enabled] = useState(finePointer)
  const state = useSyncExternalStore(cursorStore.subscribe, cursorStore.get)
  const { pathname } = useLocation()
  const [points, setPoints] = useState<Point[] | null>(null)
  const [hidden, setHidden] = useState(false)
  const [moving, setMoving] = useState(false)
  const [word, setWord] = useState<Box[]>([])
  const [hints, setHints] = useState<Box[]>([])
  const [pinned, setPinned] = useState(false)
  const pinnedRef = useRef(false)
  const [objectBox, setObjectBox] = useState<Box | null>(null)
  const current = useRef<Point[] | null>(null)
  const frame = useRef(0)
  const blinkTimer = useRef(0)
  const lastBox = useRef<string>('')
  const lastWord = useRef<string>('')

  // --- input: clicks and selections -------------------------------------------------------
  useEffect(() => {
    if (!enabled) return
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null
    }
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
      if ((e.target as Element | null)?.closest?.(INTERACTIVE)) return
      // let the browser settle the selection first: a double-click is a selection, not a click
      requestAnimationFrame(() => {
        const sel = document.getSelection()
        const pos = charAt(e.clientX, e.clientY)
        const object = pos ? undefined : objectAt(e.target)
        if (object) {
          // a picture, chart or video is selected whole; clicking one leaves the old text
          // selection in place in Chrome, so drop it, as a word processor would
          sel?.removeAllRanges()
          return cursorStore.dispatch({ type: 'object', el: object })
        }
        if (!sel?.isCollapsed) return
        if (pos) return cursorStore.dispatch({ type: 'click', pos })
        // empty space lets go of a selected object
        cursorStore.dispatch({ type: 'object' })
      })
    }
    const onSelection = () => {
      // Vim's Visual mode draws its own selection; it is not the reader dragging
      if (cursorStore.get().vim?.visual) return
      const sel = document.getSelection()
      if (!sel || !sel.rangeCount) return
      if (sel.isCollapsed) return cursorStore.dispatch({ type: 'select', collapsed: true })
      cursorStore.dispatch({ type: 'select', collapsed: false, pos: selectionHead(sel) })
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('selectionchange', onSelection)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('selectionchange', onSelection)
    }
  }, [enabled])

  // --- back in the starting state (the logo was clicked): forget where the block was -------
  useEffect(() => {
    if (state.mode !== 'start') return
    cancelAnimationFrame(frame.current)
    current.current = null
    lastBox.current = ''
    lastWord.current = ''
    setPoints(null)
    setWord([])
    setHints([])
  }, [state.mode])

  // --- keyboard: arrows move the cursor a character or a line, Enter follows a link ---------------------------
  useEffect(() => {
    if (!enabled || state.mode !== 'live') return
    // the column the cursor wants on up/down, kept across short lines as Vim does
    let want: { x: number; from: unknown } | null = null
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      // the pretend edit in the read-only page takes the keys while it is on (ghost.ts)
      if (ghostActive()) {
        if (ghostKey(e)) e.preventDefault()
        return
      }
      // Esc leaves Insert mode in the contact form, back to Normal mode on the field's label
      if (e.key === 'Escape' && cursorStore.get().vim?.insert) {
        const field = document.activeElement
        e.preventDefault()
        ;(field as HTMLElement | null)?.blur()
        leaveInsert(field)
        return
      }
      // typing on the Vim command line takes every key
      if (cursorStore.get().vim?.cmd !== undefined) {
        if (vimKey(e)) e.preventDefault()
        return
      }
      if (e.key === 'Enter' && follow(e)) return
      const motion = ARROWS[e.key]
      if (!motion) {
        const focus = document.activeElement
        if (focus && focus !== document.body && focus.closest(INTERACTIVE + ', [tabindex]:not([tabindex="-1"])')) return
        // the Vim easter egg: hjkl, w/b/e, gg/G, /search, :q and the rest
        if (vimKey(e)) e.preventDefault()
        return
      }
      if (e.metaKey || e.shiftKey) return
      // Ctrl (Option on a Mac): left/right jump by word, up/down jump between section titles
      const byWord = e.ctrlKey || e.altKey
      // typing in a form field, or a key meant for a focused control, keeps its usual meaning
      const focus = document.activeElement
      if (focus && focus !== document.body && focus.closest(INTERACTIVE + ', [tabindex]:not([tabindex="-1"])')) return
      const s = cursorStore.get()
      if (!s.pos) return
      const [axis, dir] = motion
      let next
      if (axis === 'char') {
        want = null
        next = byWord ? stepWord(s.pos, dir) : stepChar(s.pos, dir)
      } else if (byWord) {
        want = null
        next = stepHeading(s.pos, dir)
      } else {
        const r = charRect(s.pos)
        if (!r) return
        if (!want || want.from !== s.pos) want = { x: (r.left + r.right) / 2, from: null }
        next = stepLine(s.pos, dir, want.x)
      }
      e.preventDefault() // the arrows move the cursor, not the page
      if (!next) return
      document.getSelection()?.removeAllRanges()
      cursorStore.dispatch({ type: 'move', pos: next })
      if (want) want.from = cursorStore.get().pos
      // keep it on screen, below the sticky header, like an editor scrolling with the cursor
      const r = charRect(next)
      if (!r || inHeader(next)) return // the header never scrolls away
      const top = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + SCROLL_MARGIN
      // instant, not the site's smooth scrolling, so the block and the page move together.
      // A section jump brings its title up under the header, like Vim's zt.
      if (byWord && axis === 'line') window.scrollBy({ top: r.top - top, behavior: 'instant' })
      else reveal(next, SCROLL_MARGIN)
    }
    // Enter on a link's or button's text activates it, like a click (Ctrl/Cmd/Shift keep their usual new-tab meanings)
    const follow = (e: KeyboardEvent): boolean => {
      if (e.defaultPrevented || e.altKey) return false
      const focus = document.activeElement
      if (focus && focus !== document.body && focus.closest(INTERACTIVE + ', [tabindex]:not([tabindex="-1"])')) return true
      const s = cursorStore.get()
      const link = s.object ? undefined : s.pos?.node.parentElement?.closest('a[href], button')
      if (!link) return false
      e.preventDefault()
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }))
      return true
    }
    // with Vim open, focusing a form field (by mouse or Tab) is Insert mode too, and leaving it ends it
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element
      if (cursorStore.get().vim && el.matches?.('input, textarea') && el.closest('[data-nvim-insert]')) cursorStore.dispatch({ type: 'vim', bar: { insert: true, message: undefined, error: false } })
    }
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Element | null
      if (next?.matches?.('input, textarea') && next.closest('[data-nvim-insert]')) return
      if (cursorStore.get().vim?.insert) cursorStore.dispatch({ type: 'vim', bar: { insert: false } })
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [enabled, state.mode])

  // --- the logo's own cursor hides once this one is live -----------------------------------
  useEffect(() => {
    document.documentElement.classList.toggle('nvim-live', enabled && state.mode === 'live')
  }, [enabled, state.mode])

  // --- the Vim bar: room for it at the end of the page, and its ruler ---------------------------
  const vimOpen = !!state.vim
  useEffect(() => {
    document.documentElement.classList.toggle('nvim-vim', vimOpen)
  }, [vimOpen])
  const [ruler, setRuler] = useState({ at: '', where: '' })
  useEffect(() => {
    if (!vimOpen) return
    const update = () => {
      const pos = cursorStore.get().pos
      if (!pos) return
      const below = document.documentElement.scrollHeight - window.scrollY - window.innerHeight
      const above = window.scrollY
      const where = above <= 0 && below <= 1 ? 'All' : above <= 0 ? 'Top' : below <= 1 ? 'Bot' : `${Math.round((above * 100) / (above + below))}%`
      setRuler({ at: `${lineNumber(pos)},${column(pos)}`, where })
    }
    update()
    let queued = 0
    const onScroll = () => {
      cancelAnimationFrame(queued)
      queued = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(queued)
    }
  }, [vimOpen, state.pos, pathname])
  const [matches, setMatches] = useState<Box[]>([])

  // --- placement: measure the character and glide (or jump) to it ---------------------------
  useLayoutEffect(() => {
    if (!enabled || state.mode !== 'live') return
    const place = () => {
      const s = cursorStore.get()
      let pos = s.pos
      if (!pos || !charRect(pos)) {
        // the text it sat on is gone (new page, changed chapter): start at the top, like a fresh buffer
        const main = document.getElementById('main')
        pos = firstCharIn(main?.querySelector('h1') ?? main)
        if (pos) cursorStore.dispatch({ type: 'relocate', pos })
        return
      }
      // typing a command: the cursor goes down into the command line, as it does in Neovide
      // (and into the :help window while it is open)
      const caret = s.vim?.cmd !== undefined ? document.querySelector('.nvim-cmd-caret') : s.vim?.help !== undefined ? document.querySelector('.nvim-help-caret') : null
      const pin = !!caret || inHeader(pos)
      if (pin !== pinnedRef.current) {
        // switching between page and window coordinates: carry the drawn block across so the glide starts where it is
        const sign = pin ? -1 : 1
        current.current = current.current?.map((p) => ({ x: p.x + sign * window.scrollX, y: p.y + sign * window.scrollY })) ?? null
        pinnedRef.current = pin
        lastBox.current = ''
        setPinned(pin)
      }
      const hl = s.vim?.hlsearch
      const found = hl ? toPage(matchRects(hl)) : []
      setMatches((old) => (JSON.stringify(old) === JSON.stringify(found) ? old : found))
      const c = caret?.getBoundingClientRect()
      // during the pretend edit the cursor is Insert mode's thin bar after the typed text
      const g = s.vim?.ghost ? ghostCaret() : undefined
      const o = offset(pin)
      const box = c ? { left: c.left, top: c.top, width: c.width, height: c.height } : g ? { ...g, left: g.left + o.x, top: g.top + o.y } : targetBox(pos, pin)
      if (!box) return
      const words = caret ? [] : toPage(wordRects(pos), pin)
      const starts = caret ? [] : toPage(lineWordStarts(pos), pin)
      const wordKey = JSON.stringify([words, starts])
      if (wordKey !== lastWord.current) {
        lastWord.current = wordKey
        setWord(words)
        setHints(starts)
      }
      const key = `${box.left}|${box.top}|${box.width}|${box.height}`
      if (key === lastBox.current) return
      lastBox.current = key
      moveTo(box)
    }

    const moveTo = (box: Box) => {
      cancelAnimationFrame(frame.current)
      setMoving(true)
      window.clearTimeout(blinkTimer.current)
      blinkTimer.current = window.setTimeout(() => setMoving(false), BLINK_RESUME_MS)
      const from = current.current
      if (!from || prefersReducedMotion()) {
        current.current = boxCorners(box)
        setPoints(current.current)
        return
      }
      const plan = planSmear(from, box)
      const start = performance.now()
      const tick = (now: number) => {
        const { points: p, done } = smearAt(plan, now - start)
        current.current = p
        setPoints(p)
        if (!done) frame.current = requestAnimationFrame(tick)
      }
      frame.current = requestAnimationFrame(tick)
    }

    place()
    // text reflows (resize, fonts, content changes) move the character under the cursor
    let queued = 0
    const queue = () => {
      cancelAnimationFrame(queued)
      queued = requestAnimationFrame(place)
    }
    const ro = new ResizeObserver(queue)
    ro.observe(document.body)
    const mo = new MutationObserver(queue)
    const main = document.getElementById('main')
    if (main) mo.observe(main, { childList: true, subtree: true, characterData: true })
    document.fonts?.ready.then(queue)
    return () => {
      ro.disconnect()
      mo.disconnect()
      cancelAnimationFrame(queued)
    }
  }, [enabled, state.mode, state.pos, pathname, state.vim?.cmd, state.vim?.hlsearch, state.vim?.help, state.vim?.ghost])

  // --- a selected object gets a frame with handles, kept on it as the page reflows -----------
  useLayoutEffect(() => {
    const el = state.object
    if (!enabled || !el) return setObjectBox(null)
    const measure = () => {
      if (!el.isConnected) return cursorStore.dispatch({ type: 'object' })
      const dpr = window.devicePixelRatio || 1
      const snap = (v: number) => Math.round(v * dpr) / dpr
      const r = el.getBoundingClientRect()
      // the frame stands off the object by a margin, as a word processor's selection does
      const left = snap(r.left + window.scrollX - OBJECT_PAD)
      const top = snap(r.top + window.scrollY - OBJECT_PAD)
      setObjectBox({ left, top, width: snap(r.right + window.scrollX + OBJECT_PAD) - left, height: snap(r.bottom + window.scrollY + OBJECT_PAD) - top })
    }
    measure()
    // the selection tint fills the object's own background, so a cut-out photo sits on it like a card
    el.setAttribute('data-nvim-selected', '')
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    ro.observe(el)
    return () => {
      ro.disconnect()
      el.removeAttribute('data-nvim-selected')
    }
  }, [enabled, state.object, pathname])

  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    window.clearTimeout(blinkTimer.current)
  }, [])

  // --- keep it from floating over the sticky header when its text scrolls underneath --------
  useEffect(() => {
    if (!enabled || state.mode !== 'live') return
    const check = () => {
      const pos = cursorStore.get().pos
      const header = document.querySelector('header')
      if (!pos || !header) return setHidden(false)
      const r = charRect(pos)
      const inHeader = header.contains(pos.node)
      setHidden(!!r && !inHeader && r.top < header.getBoundingClientRect().bottom)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [enabled, state.mode, state.pos, points])

  if (!enabled || state.mode !== 'live' || !points) return null
  return createPortal(
    <>
      {/* the word highlight steps aside while text or an object is selected, so the selection reads on its own */}
      {!state.visual && !state.object && !hidden && !state.vim?.insert && !state.vim?.visual && !state.vim?.ghost && word.map((b, i) => (
        <div key={i} className="nvim-word" aria-hidden data-nvim-skip style={{ position: pinned ? 'fixed' : undefined, left: b.left, top: b.top, width: b.width, height: b.height }} />
      ))}
      {/* the first letter of each word on the cursor's line is underlined, as in the logo */}
      {!state.visual && !state.object && !hidden && !state.vim?.insert && !state.vim?.visual && !state.vim?.ghost && hints.map((b, i) => (
        <div key={i} className="nvim-hint" aria-hidden data-nvim-skip style={{ position: pinned ? 'fixed' : undefined, left: b.left, top: b.top, width: b.width, height: b.height }} />
      ))}
      {/* 'hlsearch': every match of the last search stays marked until :noh */}
      {state.vim?.hlsearch && matches.map((b, i) => (
        <div key={i} className="nvim-match" aria-hidden data-nvim-skip style={{ left: b.left, top: b.top, width: b.width, height: b.height }} />
      ))}
      {state.vim?.help !== undefined && <HelpWindow line={state.vim.help} />}
      {state.vim && <VimBarView bar={state.vim} file={fileName(pathname)} ruler={ruler} writable={!!writableRegion(state.pos)} />}
      <svg className={`nvim-cursor${moving ? '' : ' nvim-cursor-idle'}`} width="1" height="1" aria-hidden style={{ position: pinned ? 'fixed' : undefined, opacity: (hidden && state.vim?.cmd === undefined) || state.object || state.vim?.insert ? 0 : 1 }} data-nvim-skip>
        <polygon points={points.map((p) => `${p.x},${p.y}`).join(' ')} />
      </svg>
      {/* like a locked picture in an office app: a frame with fixed corner marks and a padlock, no
          sizing or rotate handles, so it reads as selected but not editable */}
      {objectBox && (
        <div className="nvim-object" aria-hidden data-nvim-skip style={{ left: objectBox.left, top: objectBox.top, width: objectBox.width, height: objectBox.height }}>
          {CORNERS.map((c) => (
            <span key={c} className={`nvim-corner nvim-corner-${c}`} />
          ))}
          <svg className="nvim-lock" viewBox="0 0 16 16" width="16" height="16">
            <rect x="3" y="7" width="10" height="7.5" rx="1" />
            <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" />
          </svg>
        </div>
      )}
    </>,
    document.body,
  )
}

/**
 * Neovim's bottom two rows: the status line (file name, [RO], ruler) and the command line
 * (messages, the command being typed, pending keys). A message of several lines takes over
 * the rows above, ending in Neovim's "Press ENTER" prompt.
 */
function VimBarView({ bar, file, ruler, writable }: { bar: NonNullable<ReturnType<typeof cursorStore.get>['vim']>; file: string; ruler: { at: string; where: string }; writable: boolean }) {
  const message = bar.message ?? []
  if (bar.more) {
    return (
      <div className="nvim-bar" aria-live="polite" data-nvim-skip>
        {message.map((line, i) => (
          <div key={i} className={`nvim-row${i > 0 && bar.error ? ' nvim-error' : ''}`}>
            {line}
          </div>
        ))}
        <div className="nvim-row nvim-more">Press ENTER or type command to continue</div>
      </div>
    )
  }
  return (
    <div className="nvim-bar" aria-live="polite" data-nvim-skip>
      <div className="nvim-row nvim-status">
        {/* the contact form is writable, so there the [RO] flag drops, as on a buffer you can edit */}
        <span className="nvim-file">{writable ? file : `${file} [RO]`}</span>
        <span className="nvim-ruler">
          <span>{ruler.at}</span>
          <span>{ruler.where}</span>
        </span>
      </div>
      <div className="nvim-row nvim-cmdline">
        {bar.cmd !== undefined ? (
          <span>
            {bar.cmd}
            <span className="nvim-cmd-caret"> </span>
          </span>
        ) : bar.insert || (bar.ghost && !bar.ghost.deleting) ? (
          <span className="nvim-mode">-- INSERT --</span>
        ) : bar.visual && !message.length ? (
          <span className="nvim-mode">{bar.visual.line ? '-- VISUAL LINE --' : '-- VISUAL --'}</span>
        ) : (
          <span className={bar.error ? 'nvim-error' : undefined}>{message[0] ?? ''}</span>
        )}
        <span className="nvim-ruler">
          <span>{bar.cmd === undefined ? (bar.aside ?? '') : ''}</span>
          <span className="nvim-showcmd">{bar.pending ?? ''}</span>
        </span>
      </div>
    </div>
  )
}

/**
 * The :help window, opened as Neovim does: a split across the top of the screen with the
 * help file, its own status line ("[Help][RO]"), and the cursor in it until :q.
 */
function HelpWindow({ line }: { line: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    ref.current?.querySelector('.nvim-help-current')?.scrollIntoView({ block: 'nearest' })
  }, [line])
  const last = HELP_LINES.length - 1
  const where = line === 0 ? 'Top' : line === last ? 'Bot' : `${Math.round((line * 100) / last)}%`
  return (
    <div className="nvim-help" data-nvim-skip aria-label="Help">
      <div ref={ref} className="nvim-help-text">
        {HELP_LINES.map((text, i) => (
          <div key={i} className={`nvim-help-line${i === line ? ' nvim-help-current' : ''}`}>
            {i === line ? (
              <>
                <span className="nvim-help-caret">{text[0] ?? ' '}</span>
                {text.slice(1)}
              </>
            ) : (
              text || ' '
            )}
          </div>
        ))}
      </div>
      <div className="nvim-row nvim-status">
        <span className="nvim-file">{HELP_FILE} [Help][RO]</span>
        <span className="nvim-ruler">
          <span>{`${line + 1},1`}</span>
          <span>{where}</span>
        </span>
      </div>
    </div>
  )
}
