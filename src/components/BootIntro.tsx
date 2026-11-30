import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { isPortfolioPage, setBootLine, typeMs } from './bootState'
import { prefersReducedMotion } from './motion'

/**
 * The entrance on every full page load: a blank terminal, someone types `whoami` at a small
 * `~/` prompt and presses Enter, and the whole site prints below that line as the command's
 * output. The command line stays above the site until the next reload.
 *
 * The page builds top to bottom only as far as the window shows, a whole window's height
 * taking one second; scrolling further builds more at the same speed. What is built stays
 * built when scrolling back, until the next reload. The first visit to each other portfolio
 * page (not the easter eggs) prints that page the same way, below the header. A key or a
 * click while the command types finishes it at once; with reduced motion it never runs.
 */
const COMMAND = 'whoami'
/** One window height of page builds in this long */
const BUILD_MS_PER_SCREEN = 1000
/** The build advances in whole text lines, like a terminal printing */
const LINE_PX = 24

type Stage = 'idle' | 'typing' | 'enter' | 'build' | 'gone'


export function BootIntro() {
  const [stage, setStage] = useState<Stage>(() => (prefersReducedMotion() ? 'gone' : 'idle'))
  const [typed, setTyped] = useState(0)
  const cover = useRef<HTMLDivElement>(null)
  // a page printing after an in-site navigation: builds from below the header; key restarts it
  const [pageBuild, setPageBuild] = useState<{ key: number; top: number } | null>(null)
  const { pathname } = useLocation()
  const visited = useRef<Set<string> | null>(null)

  // first visit to a portfolio page in this load: cover it at once (before it paints), then print it
  useLayoutEffect(() => {
    if (!visited.current) {
      visited.current = new Set([pathname]) // the page the site was opened on prints with whoami
      return
    }
    if (visited.current.has(pathname) || !isPortfolioPage(pathname) || prefersReducedMotion()) {
      setPageBuild(null)
      return
    }
    visited.current.add(pathname)
    if (stage !== 'gone') setStage('gone') // navigated while whoami still typed or printed: that page is gone anyway
    setBootLine({ typed: COMMAND, caret: false })
    setPageBuild((b) => ({ key: (b?.key ?? 0) + 1, top: document.querySelector('header')?.getBoundingClientRect().bottom ?? 0 }))
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  // a fresh terminal starts at the top: no restoring the old scroll spot, and no scrolling
  // while the command types (the page under the cover would move unseen)
  const typingCommand = stage === 'idle' || stage === 'typing' || stage === 'enter'
  useLayoutEffect(() => {
    if (!typingCommand) return
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.documentElement.classList.add('boot-lock')
    return () => document.documentElement.classList.remove('boot-lock')
  }, [typingCommand])

  // the command line lives at the top of the page (Layout), above the cover that hides the rest
  useLayoutEffect(() => {
    if (stage === 'idle' || stage === 'typing') setBootLine({ typed: COMMAND.slice(0, typed), caret: true })
    if (stage === 'build') setBootLine({ typed: COMMAND, caret: false })
  }, [stage, typed])

  // typing: a person, so the gaps between keys are uneven
  useEffect(() => {
    const timers: number[] = []
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))
    if (stage === 'idle') later(550, () => setStage('typing'))
    if (stage === 'typing') {
      if (typed < COMMAND.length) later(70 + Math.random() * 110, () => setTyped((n) => n + 1))
      else later(320, () => setStage('enter'))
    }
    if (stage === 'enter') later(90, () => setStage('build'))
    return () => timers.forEach(clearTimeout)
  }, [stage, typed])

  // building: a line runs down the window at one window height a second and never goes back
  // up. Above it, images and lines simply appear; text types itself out word by word, like a
  // streamed reply (the text stays in place, only painted transparent until typed, so nothing
  // in the layout moves)
  const building = pageBuild ? `page${pageBuild.key}` : stage === 'build' ? 'boot' : null
  useEffect(() => {
    if (!building) return
    const fromPage = building !== 'boot'
    // the boot builds from below the command line; a new page from below the (already built) header.
    // A new page waits a frame so the layout's scroll to the top has happened.
    let built = 0 // page y the site is built down to
    let last = performance.now()
    let frame = 0
    let headerBuilt = fromPage
    const header = document.querySelector('header')
    let typing: ReturnType<typeof hideText> = null
    let started = false
    const tick = (now: number) => {
      if (!started) {
        started = true
        // from the top of what the window shows, so the view never waits on the page above it
        const viewTop = window.scrollY + (header?.getBoundingClientRect().bottom ?? 0)
        built = fromPage ? viewTop : Math.max(cmdBottom() + window.scrollY, viewTop)
        typing = hideText(fromPage ? header : null)
      }
      const speed = window.innerHeight / BUILD_MS_PER_SCREEN
      const target = window.scrollY + window.innerHeight
      // a jump far down (a section link, the End key) starts the line at the top of the view,
      // rather than leaving the screen blank while it runs down the page above
      const viewTop = window.scrollY + (header?.getBoundingClientRect().bottom ?? 0)
      if (viewTop > built) built = viewTop
      built = Math.min(Math.max(built, target), built + speed * (now - last))
      last = now
      const shown = Math.floor(built / LINE_PX) * LINE_PX
      headerBuilt ||= shown - window.scrollY >= (header?.getBoundingClientRect().bottom ?? 0)
      if (cover.current) {
        // the cover hides what is not built yet; once the sticky header is built it stays above the cover
        cover.current.style.top = `${Math.max(0, shown - window.scrollY)}px`
        cover.current.style.zIndex = headerBuilt ? '39' : '80'
      }
      const { done: typingDone, busy } = typing?.step(shown, now) ?? { done: true, busy: false }
      if (built >= document.documentElement.scrollHeight && typingDone) return fromPage ? setPageBuild(null) : setStage('gone')
      // the view is built and typed: rest until the visitor scrolls or the window changes
      if (built >= target && !busy) {
        frame = 0
        return
      }
      frame = requestAnimationFrame(tick)
    }
    const wake = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    window.addEventListener('scroll', wake, { passive: true })
    window.addEventListener('resize', wake)
    // the page growing (an image loading) can move unbuilt text into view without a scroll
    const grown = new ResizeObserver(wake)
    grown.observe(document.body)
    return () => {
      grown.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', wake)
      window.removeEventListener('resize', wake)
      typing?.done()
    }
  }, [building])

  // a key or a click before the build starts: done, everything built (once building, keys
  // and the wheel scroll as usual, and the build follows)
  useEffect(() => {
    if (stage === 'gone' || stage === 'build') return
    const skip = () => {
      setBootLine({ typed: COMMAND, caret: false })
      setStage('gone')
    }
    window.addEventListener('keydown', skip, true)
    window.addEventListener('pointerdown', skip, true)
    return () => {
      window.removeEventListener('keydown', skip, true)
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [stage === 'gone' || stage === 'build']) // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'gone' && !pageBuild) return null
  return <div ref={cover} className="boot" style={pageBuild ? { top: pageBuild.top, zIndex: 39 } : undefined} aria-hidden />
}

/** Bottom of the command line in the window (0 before it is drawn) */
const cmdBottom = () => document.querySelector('.boot-cmd')?.getBoundingClientRect().bottom ?? 0


/**
 * Hides every bit of text on the page with a CSS highlight (`::highlight(boot-untyped)` paints
 * it transparent), then types each one out once the build line passes it: word by word, the
 * highlight shrinking from the front. No DOM change at all, so React's text is never touched.
 * Returns null where the browser has no CSS highlights; the build line alone then shows text.
 */
function hideText(skip: Element | null) {
  const registry = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
  const HighlightCtor = (window as unknown as { Highlight?: new (...r: Range[]) => Set<Range> }).Highlight
  const root = document.getElementById('root')
  if (!registry || !HighlightCtor || !root) return null
  const pieces: { node: Text; range: Range; top: number; start: number }[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (!n.data.trim() || n.parentElement?.closest('.boot-cmd, .sr-only, script, style') || skip?.contains(n)) continue
    const range = document.createRange()
    range.selectNodeContents(n)
    const r = range.getBoundingClientRect()
    if (!r.width && !r.height) continue
    pieces.push({ node: n, range, top: r.top + window.scrollY, start: 0 })
  }
  const hidden = new HighlightCtor(...pieces.map((p) => p.range))
  registry.set('boot-untyped', hidden)
  let left = pieces.length
  // images loading or fonts swapping move text after it was measured: measure the untyped again
  let moved = false
  const resized = new ResizeObserver(() => (moved = true))
  resized.observe(root)
  return {
    /** Types what the build line has passed; done once every piece is typed, busy while one is typing */
    step(builtTo: number, now: number): { done: boolean; busy: boolean } {
      if (moved) {
        moved = false
        for (const p of pieces) if (!p.start && p.node.isConnected) p.top = p.range.getBoundingClientRect().top + window.scrollY
      }
      let busy = false
      for (const p of pieces) {
        if (p.start < 0 || p.top >= builtTo) continue
        busy = true
        if (!p.start) p.start = now
        const text = p.node.data
        const f = Math.min(1, (now - p.start) / typeMs(text.length))
        let upTo = Math.floor(text.length * f)
        // whole words, like a streamed reply
        if (f < 1) upTo = Math.max(0, text.lastIndexOf(' ', upTo) + 1)
        if (f >= 1 || !p.node.isConnected) {
          hidden.delete(p.range)
          p.start = -1
          left--
        } else if (upTo > 0) p.range.setStart(p.node, Math.min(upTo, text.length))
      }
      return { done: left === 0, busy }
    },
    /** Shows all text again */
    done() {
      resized.disconnect()
      registry.delete('boot-untyped')
    },
  }
}
