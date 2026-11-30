import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { site } from '../content/load'
import { whatsappLink } from '../lib/format'
import { NvimCursor } from '../cursor/NvimCursor'
import { cursorStore } from '../cursor/state'
import { BootIntro } from './BootIntro'
import { getBootLine, useBootLine } from './bootState'
import { ClaudeEgg } from './ClaudeEgg'
import { SpiderSense } from './SpiderSense'

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light')
    } catch {
      /* storage unavailable */
    }
  }, [dark])
  return (
    <button
      type="button"
      onClick={() => setDark((d) => !d)}
      className="h-9 rounded-[2px] border border-line px-3 font-mono text-[13px] text-fg transition-colors hover:border-fg"
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {dark ? 'Light' : 'Dark'}
    </button>
  )
}

/**
 * Nudges the logo line (and its cursorline mesh) onto whole device pixels. Text layout puts it at fractional
 * positions, which would blur its 1px points.
 */
function usePixelSnap<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const snap = () => {
      el.style.transform = ''
      const r = el.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const off = (v: number) => (Math.round(v * dpr) - v * dpr) / dpr
      el.style.transform = `translate(${off(r.left)}px, ${off(r.top)}px)`
    }
    snap()
    document.fonts?.ready.then(snap)
    window.addEventListener('resize', snap)
    return () => window.removeEventListener('resize', snap)
  }, [])
  return ref
}

/** Marks <html> while the window is unfocused, so the logo cursor goes hollow like a terminal's. */
function useWindowFocusClass() {
  useEffect(() => {
    const root = document.documentElement
    const update = () => root.classList.toggle('ls-unfocused', !document.hasFocus())
    update()
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
      document.removeEventListener('visibilitychange', update)
      root.classList.remove('ls-unfocused')
    }
  }, [])
}

/** "Lucas Santos" with each initial marked as another match of the highlighted "LS". */
function NameWithMatches({ name }: { name: string }) {
  return (
    <>
      {name.split(' ').map((word, i) => (
        <span key={word}>
          {/* a real space the site cursor can sit on */}
          {i > 0 && <span data-nvim-text> </span>}
          <span className="ls-match">{word[0]}</span>
          {word.slice(1)}
        </span>
      ))}
    </>
  )
}

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/experience', label: 'Experience' },
  { to: '/projects', label: 'Projects' },
  { to: '/#contact', label: 'Contact' },
]

export function Layout() {
  const meshRef = usePixelSnap<HTMLSpanElement>()
  // the whoami intro's command line, kept above the site it "printed" (BootIntro.tsx)
  const boot = useBootLine()
  useWindowFocusClass()
  const { pathname, hash } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const firstLoad = useRef(true)

  useEffect(() => {
    setMenuOpen(false)
    const first = firstLoad.current
    firstLoad.current = false
    // a fresh load with the whoami intro starts at the top like a new terminal, even when the
    // address still ends in a section (#contact from an earlier click): drop it
    if (hash && first && getBootLine()) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      navigate({ pathname, search: location.search }, { replace: true })
      return
    }
    if (hash) {
      // wait a frame so the target section exists after a route change
      requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView())
    } else {
      // instant, not the site's smooth scrolling: a new page starts at its top (and prints from there)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [pathname, hash])

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `py-1 text-[15px] underline-offset-[6px] decoration-1 transition-colors ${isActive ? 'text-fg underline' : 'text-muted hover:text-fg hover:underline'}`

  return (
    <div className="flex min-h-screen flex-col">
      <BootIntro />
      <SpiderSense />
      <ClaudeEgg />
      <NvimCursor />
      <a href="#main" className="btn-primary sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]">
        Skip to content
      </a>

      {boot && (
        <div className="boot-cmd" aria-hidden data-nvim-skip>
          <div className="container-page">
            <span className="boot-dir">~/</span>
            {boot.typed}
            {boot.caret && <span className="boot-caret" />}
          </div>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-line bg-bg">
        <div className="container-page flex items-center gap-6 py-3.5">
          <Link
            to="/"
            viewTransition
            className="ls-brand flex items-baseline"
            aria-label={`${site.name}, home`}
            // home also puts the site-wide cursor back in the logo, in its starting state
            onClick={() => {
              document.getSelection()?.removeAllRanges()
              cursorStore.dispatch({ type: 'reset' })
            }}
          >
            <span ref={meshRef} className="ls-prompt" aria-hidden>
              <span className="mr-1 font-normal text-muted">~/</span>
              <span className="ls-word">
                LS
              </span>
              {/* the cursor cell and the gap after it are real spaces, so the cursor steps through them */}
              <span className="ls-cursor" data-nvim-text>
                {' '}
              </span>
              <span className="ls-gap" data-nvim-text>
                {' '}
              </span>
            </span>
            <span className="hidden font-semibold sm:inline">
              <NameWithMatches name={site.name} />
            </span>
          </Link>

          <nav aria-label="Main" className="ml-auto hidden items-center gap-7 md:flex">
            {links.map((l) =>
              l.to.includes('#') ? (
                <Link key={l.to} to={l.to} className="py-1 text-[15px] text-muted underline-offset-[6px] decoration-1 transition-colors hover:text-fg hover:underline">
                  {l.label}
                </Link>
              ) : (
                <NavLink key={l.to} to={l.to} end={l.end} viewTransition className={navClass}>
                  {l.label}
                </NavLink>
              ),
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ThemeToggle />
            <button
              type="button"
              className="grid h-9 w-11 place-items-center rounded-[2px] border border-line text-fg md:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span className="relative block h-3 w-4" aria-hidden>
                <span className={`absolute left-0 h-px w-4 bg-current transition-transform ${menuOpen ? 'top-1.5 rotate-45' : 'top-0'}`} />
                <span className={`absolute top-1.5 left-0 h-px w-4 bg-current ${menuOpen ? 'opacity-0' : ''}`} />
                <span className={`absolute left-0 h-px w-4 bg-current transition-transform ${menuOpen ? 'top-1.5 -rotate-45' : 'top-3'}`} />
              </span>
            </button>
          </div>
        </div>

        <nav id="mobile-menu" aria-label="Mobile" hidden={!menuOpen} className="border-t border-line md:hidden">
          <ul className="container-page py-2">
            {links.map((l) => (
              <li key={l.to} className="border-b border-line last:border-b-0">
                <Link to={l.to} className="block py-3 text-lg font-medium">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line">
        <div className="container-page flex flex-wrap items-center gap-x-8 gap-y-3 py-6 font-mono text-[13px] text-muted">
          <span>
            © {new Date().getFullYear()} {site.name}
          </span>
          <a className="hover:text-fg hover:underline" href={site.socials.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="hover:text-fg hover:underline" href={site.socials.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a className="hover:text-fg hover:underline" href={whatsappLink(site.contact.whatsapp)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <a className="hover:text-fg hover:underline" href={`mailto:${site.contact.email}`}>
            {site.contact.email}
          </a>
          <a className="hover:text-fg hover:underline sm:ml-auto" href={`https://github.com/${site.cms.repo}`} target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
