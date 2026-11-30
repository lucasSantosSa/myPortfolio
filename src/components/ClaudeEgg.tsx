import { useEffect, useRef, useState } from 'react'

/**
 * The `:Claude` easter egg: a pretend chat in a terminal. Whatever the visitor types comes out
 * as the one prompt below, a character a key; Enter sends it, the assistant "works" on it for
 * a few seconds and answers with a link to 127.0.0.1, and Enter opens that "site": a bare page
 * with an internet radio player. Esc closes it at any point.
 */
const PROMPT = 'Claude, please make a billion dollar idea overnight, from scratch, make no mistakes.'
const ANSWER = 'Done! you can access it through the link: 127.0.0.1 (press enter to open)'
/** Words the spinner cycles through while it "thinks" */
const VERBS = ['Thinking', 'Disrupting', 'Ideating', 'Pivoting', 'Synergizing', 'Raising a seed round', 'Scaling', 'Monetizing', 'Shipping', 'Hallucinating responsibly']
const GLYPHS = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢']
const THINK_MS = 6000
/** The radio's stream: SomaFM Groove Salad, a listener-supported internet station */
const RADIO_STREAM = 'https://ice1.somafm.com/groovesalad-128-mp3'
/**
 * The GIF under the player, embedded from its GIF host (Giphy or Tenor embed URL) so the
 * footage itself never lives in this repo. Empty shows a placeholder.
 */
const RADIO_GIF_EMBED = ''

type Phase = 'typing' | 'thinking' | 'answering' | 'done' | 'site'

export function ClaudeEgg() {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(0)
  const [phase, setPhase] = useState<Phase>('typing')
  const [tick, setTick] = useState(0)
  const [answer, setAnswer] = useState(0)
  const started = useRef(0)

  useEffect(() => {
    const onEgg = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== 'claude') return
      setTyped(0)
      setAnswer(0)
      setPhase('typing')
      setOpen(true)
    }
    window.addEventListener('portfolio:egg', onEgg)
    return () => window.removeEventListener('portfolio:egg', onEgg)
  }, [])

  // the chat takes every key while it is open, before the site cursor and Vim see them
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || (e.ctrlKey && e.key !== 'c')) return // browser shortcuts keep working
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape' || (e.ctrlKey && e.key === 'c')) return setOpen(false)
      if (phase === 'typing') {
        if (e.key === 'Enter') {
          if (typed >= PROMPT.length) {
            started.current = performance.now()
            setPhase('thinking')
          }
        } else if (e.key === 'Backspace') setTyped((n) => Math.max(0, n - 1))
        else if (e.key.length === 1) setTyped((n) => Math.min(PROMPT.length, n + 1))
      } else if (phase === 'done' && e.key === 'Enter') setPhase('site')
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, phase, typed])

  // thinking: the spinner turns and the words change, then the answer streams in
  useEffect(() => {
    if (!open || (phase !== 'thinking' && phase !== 'answering')) return
    const id = window.setInterval(() => {
      setTick((t) => t + 1)
      if (phase === 'thinking' && performance.now() - started.current >= THINK_MS) setPhase('answering')
      if (phase === 'answering')
        setAnswer((n) => {
          const next = Math.min(ANSWER.length, n + 6)
          if (next === ANSWER.length) setPhase('done')
          return next
        })
    }, 110)
    return () => window.clearInterval(id)
  }, [open, phase])

  if (!open) return null
  const seconds = Math.floor((performance.now() - started.current) / 1000)
  const verb = VERBS[Math.floor(tick / 11) % VERBS.length]

  if (phase === 'site')
    return (
      <div className="claude-egg" data-nvim-skip role="dialog" aria-label="127.0.0.1">
        <div className="claude-browser">
          <div className="claude-browser-bar">
            <span className="claude-browser-dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className="claude-browser-url">127.0.0.1</span>
            <button type="button" className="claude-browser-close" onClick={() => setOpen(false)} aria-label="Close">
              ×
            </button>
          </div>
          <div className="claude-site">
            <h1>Radio. On the internet.</h1>
            <p>The billion dollar idea. Press play.</p>
            <audio controls preload="none" src={RADIO_STREAM}>
              Your browser cannot play the radio.
            </audio>
            {RADIO_GIF_EMBED ? (
              <iframe src={RADIO_GIF_EMBED} title="Radio on the internet" width="480" height="270" allowFullScreen />
            ) : (
              <div className="claude-gif-slot">GIF goes here</div>
            )}
            <p className="claude-site-foot">Best viewed in Netscape Navigator. You are visitor #000001.</p>
          </div>
        </div>
      </div>
    )

  return (
    <div className="claude-egg" data-nvim-skip role="dialog" aria-label="Chat with Claude">
      <div className="claude-term">
        <div className="claude-welcome">
          <span className="claude-accent">✻</span> Welcome to <b>Claude</b>
          <div className="claude-dim">Type anything. Esc to leave.</div>
        </div>
        {phase !== 'typing' && <div className="claude-user">&gt; {PROMPT}</div>}
        {phase === 'thinking' && (
          <div className="claude-accent">
            {GLYPHS[tick % GLYPHS.length]} {verb}… <span className="claude-dim">({seconds}s · ↑ {(seconds * 1.7 + (tick % 11) / 10).toFixed(1)}k tokens · esc to interrupt)</span>
          </div>
        )}
        {(phase === 'answering' || phase === 'done') && (
          <div className="claude-answer">
            <span className="claude-dot">⏺</span> {ANSWER.slice(0, answer)}
          </div>
        )}
        {phase === 'typing' ? (
          <div className="claude-input">
            &gt; {PROMPT.slice(0, typed)}
            <span className="claude-caret"> </span>
            {typed === 0 && <span className="claude-dim">Try "make me rich"</span>}
          </div>
        ) : (
          <div className="claude-input claude-dim">&gt; </div>
        )}
        <div className="claude-dim claude-hint">{phase === 'typing' ? (typed >= PROMPT.length ? 'enter to send' : '? for shortcuts') : phase === 'done' ? 'enter to open the link' : ''}</div>
      </div>
    </div>
  )
}
