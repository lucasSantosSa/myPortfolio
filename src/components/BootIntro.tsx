import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { setBootTyped } from './bootState'
import { prefersReducedMotion } from './motion'

/**
 * The entrance on every full page load: a blank terminal with the logo's `~/` prompt,
 * someone types `whoami` and presses Enter, and the site builds itself around the command,
 * which stays in the logo (the name beside it reads as the answer).
 *
 * The page builds top to bottom only as far as the window shows, a whole window's height
 * taking one second; scrolling further builds more at the same speed. What is built stays
 * built when scrolling back, until the next reload. Navigating inside the site never runs it.
 * A key or a click while it types finishes it at once; with reduced motion it never runs.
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
  const [at, setAt] = useState<{ left: number; top: number; height: number } | null>(null)
  const cover = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)

  // the typed command sits exactly where the logo's word is, so the logo can take it over
  useLayoutEffect(() => {
    if (stage === 'gone' || stage === 'build') return
    const place = () => {
      const r = document.querySelector('.ls-prompt')?.getBoundingClientRect()
      if (r) setAt({ left: r.left, top: r.top, height: r.height })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [stage])

  // typing: a person, so the gaps between keys are uneven
  useEffect(() => {
    const timers: number[] = []
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))
    if (stage === 'idle') later(550, () => setStage('typing'))
    if (stage === 'typing') {
      if (typed < COMMAND.length) later(70 + Math.random() * 110, () => setTyped((n) => n + 1))
      else later(320, () => setStage('enter'))
    }
    if (stage === 'enter')
      later(90, () => {
        // the logo now shows the command itself, in the same cells
        setBootTyped(true)
        setStage('build')
      })
    return () => timers.forEach(clearTimeout)
  }, [stage, typed])

  // building: everything below the build line stays blank; the line runs down to the bottom
  // of the window at one window height a second, and never goes back up
  useEffect(() => {
    if (stage !== 'build') return
    let built = 0 // page y the site is built down to
    let last = performance.now()
    let frame = 0
    let headerBuilt = false
    const header = document.querySelector('header')
    const tick = (now: number) => {
      const speed = window.innerHeight / BUILD_MS_PER_SCREEN
      const target = window.scrollY + window.innerHeight
      built = Math.min(Math.max(built, target), built + speed * (now - last))
      last = now
      const shown = Math.floor(built / LINE_PX) * LINE_PX
      headerBuilt ||= shown - window.scrollY >= (header?.getBoundingClientRect().bottom ?? 0)
      if (cover.current) {
        // the cover hides what is not built yet; once the sticky header is built it stays above the cover
        cover.current.style.top = `${Math.max(0, shown - window.scrollY)}px`
        cover.current.style.zIndex = headerBuilt ? '39' : '80'
      }
      // the typed line hands over to the logo, which shows the same command in the same cells
      if (line.current && headerBuilt) line.current.style.display = 'none'
      if (built >= document.documentElement.scrollHeight) return setStage('gone')
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [stage])

  // a key or a click before the build starts: done, everything built (once building, keys
  // and the wheel scroll as usual, and the build follows)
  useEffect(() => {
    if (stage === 'gone' || stage === 'build') return
    const skip = () => {
      setBootTyped(true)
      setStage('gone')
    }
    window.addEventListener('keydown', skip, true)
    window.addEventListener('pointerdown', skip, true)
    return () => {
      window.removeEventListener('keydown', skip, true)
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [stage === 'gone' || stage === 'build']) // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'gone') return null
  return (
    <>
      <div ref={cover} className="boot" aria-hidden />
      {at && (
        <div ref={line} className="boot-line" style={{ left: at.left, top: at.top, height: at.height }} aria-hidden>
          <span className="boot-dir">~/</span>
          <span>{COMMAND.slice(0, typed)}</span>
          <span className={`boot-caret${stage === 'idle' ? ' boot-caret-blink' : ''}`}> </span>
        </div>
      )}
    </>
  )
}
