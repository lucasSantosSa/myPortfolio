import { useEffect, useLayoutEffect, useState } from 'react'
import { prefersReducedMotion } from './motion'

/**
 * The entrance for visitors arriving from outside the site: a blank terminal with the logo's
 * `~/` prompt, someone types `whoami`, presses Enter, and the whole site renders top to
 * bottom in a seventh of a second, the logo's `LS` standing as the answer. Once per browser
 * session; a key or a click skips it; never with reduced motion.
 */
const COMMAND = 'whoami'
/** How long the site takes to "render" after Enter */
const RENDER_MS = 1000 / 7
const SEEN_KEY = 'portfolio:booted'

/** A fresh arrival: not already shown this session, and not a link from this site itself. */
function shouldBoot(): boolean {
  if (prefersReducedMotion()) return false
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // no storage (private mode): still show it, once per load
  }
  try {
    return !document.referrer || new URL(document.referrer).origin !== location.origin
  } catch {
    return true
  }
}

type Stage = 'idle' | 'typing' | 'enter' | 'render' | 'gone'

export function BootIntro() {
  const [stage, setStage] = useState<Stage>(() => (shouldBoot() ? 'idle' : 'gone'))
  const [typed, setTyped] = useState(0)
  const [at, setAt] = useState<{ left: number; top: number; height: number } | null>(null)

  // the prompt sits exactly where the logo's prompt is, so the logo is what answers
  useLayoutEffect(() => {
    if (stage === 'gone') return
    const place = () => {
      const r = document.querySelector('.ls-prompt')?.getBoundingClientRect()
      if (r) setAt({ left: r.left, top: r.top, height: r.height })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [stage === 'gone']) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stage === 'gone') return
    const timers: number[] = []
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))
    if (stage === 'idle') later(550, () => setStage('typing'))
    if (stage === 'typing') {
      // a person typing: uneven gaps between keys
      if (typed < COMMAND.length) later(70 + Math.random() * 110, () => setTyped((n) => n + 1))
      else later(320, () => setStage('enter'))
    }
    if (stage === 'enter') later(90, () => setStage('render'))
    if (stage === 'render') later(RENDER_MS, () => setStage('gone'))
    return () => timers.forEach(clearTimeout)
  }, [stage, typed])

  // any key or click skips straight to the site
  useEffect(() => {
    if (stage === 'gone') return
    const skip = () => setStage('gone')
    window.addEventListener('keydown', skip, true)
    window.addEventListener('pointerdown', skip, true)
    return () => {
      window.removeEventListener('keydown', skip, true)
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [stage === 'gone']) // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'gone') return null
  return (
    <div className={`boot${stage === 'render' ? ' boot-render' : ''}`} style={{ ['--boot-ms' as string]: `${RENDER_MS}ms` }} aria-hidden>
      {at && (
        <div className="boot-line" style={{ left: at.left, top: at.top, height: at.height }}>
          <span className="boot-dir">~/</span>
          <span>{COMMAND.slice(0, typed)}</span>
          {stage !== 'render' && <span className={`boot-caret${stage === 'idle' ? ' boot-caret-blink' : ''}`}> </span>}
        </div>
      )}
    </div>
  )
}
