import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { asset } from '../lib/format'
import type { ChapterTheme } from '../content/schema'

type Preset = ChapterTheme['preset']

/** Converts #rrggbb to "r g b" for use inside rgb(var(--x) / a). */
export function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
}

interface Surface {
  /** page background */
  bg: string
  card: string
  fg: string
  muted: string
  line: string
  chip: string
  bgSoft: string
}

const surface = (bg: string, card: string, fg: string, muted: string, line: string, chip: string, bgSoft: string): Surface => ({ bg, card, fg, muted, line, chip, bgSoft })

/**
 * Per-preset palettes, heading style and heading font. Every preset has a light and a dark
 * surface so a chapter follows the site's light/dark toggle instead of forcing one.
 */
const presets: Record<Preset, { light: Surface; dark: Surface; heading: string; font: string; label: string }> = {
  notebook: {
    label: 'Notebook',
    heading: 'font-[Caveat] text-4xl sm:text-5xl font-bold',
    font: "'Caveat', cursive",
    light: surface('#f1ede1', '#fbf8ef', '#1f2937', '#5b6472', '#d6dde8', '#eef1f6', '#f6f2e7'),
    dark: surface('#171a21', '#1e222b', '#e8eaef', '#a4abb8', '#323845', '#262b35', '#1b1f27'),
  },
  print: {
    label: 'Print shop',
    heading: 'font-display uppercase tracking-tight font-bold',
    font: "'Archivo', sans-serif",
    light: surface('#f5f4ef', '#ffffff', '#1d1d1b', '#5d5d58', '#dcdbd3', '#eeede6', '#efeee8'),
    dark: surface('#151514', '#1d1d1b', '#efeee8', '#a8a7a0', '#33332f', '#262624', '#191918'),
  },
  chalkboard: {
    label: 'Classroom',
    heading: 'font-[Caveat] text-4xl sm:text-5xl font-bold',
    font: "'Caveat', cursive",
    light: surface('#eef2ea', '#f8faf5', '#17291f', '#4b5f52', '#cfdacc', '#e3eadf', '#f3f6f0'),
    dark: surface('#162e22', '#1f3a2c', '#f1f5ec', '#b9c9b5', '#3c5a49', '#2a4a39', '#1b3628'),
  },
  academic: {
    label: 'University',
    heading: 'font-display font-bold',
    font: "'Archivo', sans-serif",
    light: surface('#efe5d0', '#fbf6ea', '#2b2118', '#6b5d4f', '#ddcfb5', '#f1e7d4', '#f4ecdb'),
    dark: surface('#1c1611', '#251e17', '#f1e9dc', '#b9aa98', '#3e3329', '#2e261e', '#211a14'),
  },
  blueprint: {
    label: 'Blueprint',
    heading: 'font-mono uppercase tracking-wide font-semibold',
    font: "'IBM Plex Mono', monospace",
    light: surface('#e8f0fa', '#f5f9fe', '#0b2f5c', '#41618a', '#c3d5ec', '#dce8f6', '#eef4fb'),
    dark: surface('#072c5a', '#0b3a7a', '#eaf4ff', '#a8c4e6', '#2a5ea3', '#124a92', '#0a356c'),
  },
  terminal: {
    label: 'Terminal',
    heading: 'font-mono font-semibold',
    font: "'IBM Plex Mono', monospace",
    light: surface('#eef4ef', '#f8fbf8', '#0f2416', '#4a6655', '#cddbd1', '#e1ebe3', '#f3f8f4'),
    dark: surface('#020503', '#070d08', '#d1fadf', '#7fb894', '#1d3324', '#102016', '#060b07'),
  },
  editorial: {
    label: 'Editorial',
    heading: 'font-display uppercase font-bold tracking-tight',
    font: "'Archivo', sans-serif",
    light: surface('#f3efe6', '#fbf9f4', '#141414', '#55524c', '#d9d3c6', '#ebe6db', '#f7f4ec'),
    dark: surface('#141413', '#1c1b1a', '#f1eee8', '#a9a59e', '#34322e', '#262523', '#181817'),
  },
  outdoors: {
    label: 'Outdoors',
    heading: 'font-display font-bold',
    font: "'Archivo', sans-serif",
    light: surface('#eef3ef', '#f8fbf9', '#13231c', '#4f6459', '#cddad2', '#e2ebe5', '#f3f7f4'),
    dark: surface('#0f1c17', '#15261f', '#eef4ef', '#a9bbb1', '#284036', '#1c3229', '#12221c'),
  },
  legal: {
    label: 'Legal',
    heading: 'font-display font-semibold',
    font: "'Archivo', sans-serif",
    light: surface('#e8eef6', '#f6f8fb', '#0d1b2a', '#4f5d6e', '#d0dae6', '#e2e9f2', '#eef2f7'),
    dark: surface('#0d1623', '#131e2d', '#e8eef6', '#a3b0c0', '#283547', '#1b2738', '#101a28'),
  },
  harvest: {
    label: 'Harvest',
    heading: 'font-display font-bold',
    font: "'Archivo', sans-serif",
    light: surface('#f8eedb', '#fffaf0', '#2d1a0e', '#6e5a48', '#ead9ba', '#f4e7cc', '#fbf3e3'),
    dark: surface('#1d140c', '#271b11', '#f6ead8', '#bba68f', '#45321f', '#322415', '#22170e'),
  },
  travel: {
    label: 'Travel',
    heading: 'font-display font-bold',
    font: "'Archivo', sans-serif",
    light: surface('#f6f3f0', '#fdfbf9', '#1b191f', '#5c5762', '#dcd6d0', '#ece7e2', '#f9f7f4'),
    dark: surface('#141318', '#1d1b22', '#f4f1ee', '#a9a3a0', '#2f2c35', '#26232c', '#18171d'),
  },
}

export const presetHeading = (theme?: ChapterTheme) => (theme ? presets[theme.preset].heading : '')

/* ---------- contrast helpers ---------- */

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)]
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

/**
 * Nudges a chapter colour toward white (dark pages) or black (light pages) until it reads as
 * text on that background, so the same brand colour works in both themes.
 */
export function readableOn(color: string, bg: string, min = 4.5): string {
  const target = luminance(bg) < 0.2 ? '#ffffff' : '#000000'
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(color, target, t)
    if (contrast(c, bg) >= min) return c
  }
  return target
}

/** Resolved colours for a chapter in the current site theme. */
export function chapterPalette(theme: ChapterTheme, dark: boolean) {
  const s = presets[theme.preset][dark ? 'dark' : 'light']
  // readable on both the page and the card
  const accent = readableOn(readableOn(theme.primary, s.card), s.bg)
  // filled buttons: white text on light pages, page-coloured text on dark pages
  const onAccent = dark ? s.bg : '#ffffff'
  const fill = readableOn(accent, onAccent)
  return { surface: s, accent, fill, onAccent, secondary: readableOn(theme.secondary, s.bg, 3) }
}

/** Tracks the site's light/dark class on <html>, so themed pages follow the toggle. */
export function useSiteDark(): boolean {
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const root = document.documentElement
    const obs = new MutationObserver(() => setDark(root.classList.contains('dark')))
    obs.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

const surfaceVars = (s: Surface) => ({ '--bg': s.bg, '--card': s.card, '--fg': s.fg, '--muted': s.muted, '--line': s.line, '--chip': s.chip, '--bg-soft': s.bgSoft, '--ink': s.fg })

/** Scoped CSS variables for a themed card. */
export function themeStyle(theme: ChapterTheme | undefined, dark: boolean): CSSProperties {
  if (!theme) return {}
  const p = chapterPalette(theme, dark)
  return { '--glow-a': hexToRgb(p.accent), '--glow-b': hexToRgb(p.secondary), '--on-accent': p.onAccent, '--accent-fill': p.fill, ...surfaceVars(p.surface), color: p.surface.fg } as CSSProperties
}

const THEMED_VARS = ['--glow-a', '--glow-b', '--on-accent', '--accent-fill', '--bg', '--card', '--fg', '--muted', '--line', '--chip', '--bg-soft', '--ink', '--chapter-font']

/**
 * Re-themes the whole page (background, text, cards, nav, accents, headings) while mounted,
 * in the light or dark version of the chapter's palette to match the site toggle.
 * Unmounting, e.g. navigating to another page, restores the site's own colours.
 */
export function usePageTheme(theme: ChapterTheme | undefined, dark: boolean) {
  useEffect(() => {
    const root = document.documentElement
    if (!theme) return
    const p = chapterPalette(theme, dark)
    const vars: Record<string, string> = {
      '--glow-a': hexToRgb(p.accent),
      '--glow-b': hexToRgb(p.secondary),
      '--on-accent': p.onAccent,
      '--accent-fill': p.fill,
      ...surfaceVars(p.surface),
      '--chapter-font': presets[theme.preset].font,
    }
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
    root.dataset.chapterPreset = theme.preset
    root.style.colorScheme = dark ? 'dark' : 'light'
    return () => {
      for (const k of THEMED_VARS) root.style.removeProperty(k)
      delete root.dataset.chapterPreset
      root.style.removeProperty('color-scheme')
    }
  }, [theme, dark])
}

export function LogoPlates({ theme, size = 'md' }: { theme?: ChapterTheme; size?: 'sm' | 'md' }) {
  if (!theme?.logos.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {theme.logos.map((l) => (
        <span
          key={l.src}
          className={`inline-flex items-center rounded-xl ${size === "sm" ? "h-8 px-2" : "h-16 px-3"} ${l.plate === 'dark' ? 'bg-[#16181d]' : 'bg-white'} shadow-sm ring-1 ring-black/5`}
        >
          <img src={asset(l.src)} alt={l.alt} className={`${size === "sm" ? "h-5 max-w-24" : "h-12 max-w-44"} w-auto object-contain`} />
        </span>
      ))}
    </div>
  )
}


/** Decorative art behind a themed card. Purely visual. */
export function ChapterArt({ theme, dark }: { theme?: ChapterTheme; dark: boolean }) {
  if (!theme) return null
  const { accent: p, secondary: s } = chapterPalette(theme, dark)
  /** currentColor at a given strength, so art lines follow the page's text colour in both themes */
  const ink = (pct: number) => `color-mix(in srgb, currentColor ${pct}%, transparent)`
  const layer = (style: CSSProperties, children?: ReactNode, cls = '') => (
    <div className={`pointer-events-none absolute inset-0 ${cls}`} style={style} aria-hidden>
      {children}
    </div>
  )

  switch (theme.preset) {
    case 'notebook':
      return (
        <>
          {layer({
            backgroundImage: `linear-gradient(${dark ? '#2b3a55' : '#bcd3f0'} 1px, transparent 1px), linear-gradient(90deg, ${dark ? '#2b3a55' : '#bcd3f0'} 1px, transparent 1px)`,
            backgroundSize: '22px 22px',
            opacity: 0.55,
          })}
          {layer({ left: 56, width: 2, background: dark ? '#8a3b3b' : '#ef9a9a', right: 'auto' })}
          {layer(
            {},
            <svg className="absolute top-6 right-6 h-28 w-40 opacity-80 sm:right-10" viewBox="0 0 160 112" fill="none">
              {/* doodled pixel invader + code */}
              {[
                [2, 0], [8, 0], [3, 1], [7, 1], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [8, 3], [9, 3],
                [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [0, 5], [2, 5], [8, 5], [10, 5], [3, 6], [4, 6], [6, 6], [7, 6],
              ].map(([x, y]) => (
                <rect key={`${x}-${y}`} x={90 + x * 6} y={10 + y * 6} width="5.4" height="5.4" fill={s} opacity="0.8" />
              ))}
              <text x="0" y="40" fontFamily="Caveat" fontSize="26" fill={p}>
                &lt;html&gt;
              </text>
              <text x="8" y="80" fontFamily="Caveat" fontSize="22" fill="currentColor" opacity="0.55">
                cout &lt;&lt; "hi";
              </text>
              <path d="M10 92 C 40 104, 90 84, 140 98" stroke={p} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            </svg>,
          )}
        </>
      )
    case 'print':
      return (
        <>
          {layer({
            backgroundImage: `radial-gradient(${p} 1.6px, transparent 1.8px), radial-gradient(${s} 1.6px, transparent 1.8px)`,
            backgroundSize: '14px 14px, 14px 14px',
            backgroundPosition: '0 0, 7px 7px',
            maskImage: 'radial-gradient(circle at 100% 0%, #000 0%, transparent 55%)',
            opacity: 0.55,
          })}
          {layer({ top: 0, bottom: 'auto', height: 8, background: `linear-gradient(90deg, #00a0e3 0 25%, #e6007e 25% 50%, #ffed00 50% 75%, #1d1d1b 75%)` })}
          {layer(
            {},
            ['top-5 right-5', 'bottom-5 left-5'].map((pos) => (
              <svg key={pos} className={`absolute ${pos} h-10 w-10`} viewBox="0 0 40 40" stroke="currentColor" fill="none" opacity="0.5">
                <circle cx="20" cy="20" r="9" />
                <path d="M20 0v40M0 20h40" />
              </svg>
            )),
          )}
        </>
      )
    case 'chalkboard':
      return (
        <>
          {layer({
            background: `radial-gradient(ellipse at 20% 10%, ${ink(8)}, transparent 50%), radial-gradient(ellipse at 80% 90%, ${ink(6)}, transparent 50%)`,
          })}
          {layer({ top: 'auto', height: 14, background: 'linear-gradient(#8b5a2b, #5c3a1a)' })}
          {layer(
            {},
            <svg className="absolute top-4 right-6 h-24 w-56 opacity-25" viewBox="0 0 220 90">
              <text x="0" y="34" fontFamily="Caveat" fontSize="34" fill="currentColor">
                Hello, class!
              </text>
              <text x="40" y="76" fontFamily="Caveat" fontSize="28" fill={p}>
                ping 8.8.8.8 ✓
              </text>
            </svg>,
          )}
        </>
      )
    case 'academic':
      return (
        <>
          {layer({ backgroundImage: `linear-gradient(transparent 31px, ${p}22 32px)`, backgroundSize: '100% 32px' })}
          {layer({ left: 18, width: 4, right: 'auto', borderLeft: `1px solid ${p}55`, borderRight: `1px solid ${p}55` })}
          {layer(
            {},
            <svg className="absolute -top-10 -right-10 h-64 w-64 opacity-[0.12]" viewBox="0 0 200 200" fill="none" stroke={p}>
              <circle cx="100" cy="100" r="92" strokeWidth="4" />
              <circle cx="100" cy="100" r="76" strokeWidth="1.5" />
              <path id="arc" d="M100 100 m-64 0 a64 64 0 1 1 128 0 a64 64 0 1 1 -128 0" />
              <text fontFamily="Archivo" fontSize="15" fill={p} letterSpacing="3">
                <textPath href="#arc">SCIENTIA · LABOR · CURIOSITAS ·</textPath>
              </text>
              <path d="M100 66 l10 22 24 3 -18 16 5 24 -21 -12 -21 12 5 -24 -18 -16 24 -3 z" fill={p} />
            </svg>,
          )}
        </>
      )
    case 'blueprint':
      return (
        <>
          {layer({
            backgroundImage:
              `linear-gradient(${ink(8)} 1px, transparent 1px), linear-gradient(90deg, ${ink(8)} 1px, transparent 1px), linear-gradient(${ink(4)} 1px, transparent 1px), linear-gradient(90deg, ${ink(4)} 1px, transparent 1px)`,
            backgroundSize: '80px 80px, 80px 80px, 16px 16px, 16px 16px',
          })}
          {layer(
            {},
            <svg className="absolute right-4 bottom-4 h-40 w-56 opacity-50" viewBox="0 0 220 160" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M30 80 L110 20 L190 80" />
              <path d="M24 84 L196 84" stroke={s} strokeWidth="3" />
              <path d="M196 84 v40" stroke={s} strokeWidth="3" />
              <rect x="45" y="80" width="130" height="70" />
              <rect x="70" y="105" width="28" height="45" />
              <rect x="120" y="100" width="34" height="24" />
              <path d="M30 150 h160" strokeDasharray="4 4" />
              <text x="80" y="14" fill="currentColor" fontSize="9" fontFamily="IBM Plex Mono" stroke="none">
                GUTTER · 32ft
              </text>
            </svg>,
          )}
        </>
      )
    case 'terminal':
      return (
        <>
          {layer({ backgroundImage: `repeating-linear-gradient(transparent 0 2px, rgb(0 0 0 / ${dark ? 0.25 : 0.035}) 2px 3px)` })}
          {layer(
            {},
            <pre className="absolute top-5 right-6 hidden font-mono text-xs leading-5 opacity-30 sm:block" style={{ color: p }}>
              {'$ git push -u origin main\n$ vercel --prod\n✓ deployed ufop.vercel.app\n$ python manage.py runserver'}
            </pre>,
          )}
        </>
      )
    case 'editorial':
      return (
        <>
          {layer({ background: `linear-gradient(115deg, transparent 0 68%, ${p} 68% 74%, transparent 74%)`, opacity: 0.18 })}
          {layer({ backgroundImage: `linear-gradient(90deg, currentColor 1px, transparent 1px)`, backgroundSize: '33.33% 100%', opacity: 0.05 })}
          {layer(
            {},
            <span className="absolute -top-6 right-8 font-display text-[10rem] leading-none font-bold" style={{ color: p, opacity: 0.15 }}>
              “
            </span>,
          )}
        </>
      )
    case 'outdoors':
      return layer(
        {},
        <svg className="absolute inset-x-0 bottom-0 h-40 w-full" viewBox="0 0 800 160" preserveAspectRatio="none">
          <path d="M0 160 L0 90 L90 40 L170 95 L260 30 L360 100 L460 50 L560 110 L660 45 L800 100 L800 160 Z" fill={s} opacity="0.18" />
          <path d="M0 160 L0 120 L120 80 L230 125 L340 85 L470 130 L600 90 L720 125 L800 105 L800 160 Z" fill={p} opacity="0.14" />
          <path d="M0 150 C 200 140, 420 156, 800 138" stroke="currentColor" strokeOpacity="0.35" strokeWidth="3" fill="none" />
          <path d="M0 150 C 200 140, 420 156, 800 138" stroke="currentColor" strokeOpacity="0.35" strokeWidth="9" strokeDasharray="2 14" fill="none" />
        </svg>,
      )
    case 'legal':
      return (
        <>
          {layer(
            {},
            <svg className="absolute -right-24 -bottom-24 h-96 w-96 opacity-[0.14]" viewBox="0 0 200 200" fill="none" stroke={p}>
              {[90, 72, 54, 36].map((r) => (
                <path key={r} d={`M ${100 - r} 100 A ${r} ${r} 0 1 1 100 ${100 + r}`} strokeWidth={r / 9} strokeLinecap="round" />
              ))}
            </svg>,
          )}
          {layer(
            {},
            <span className="absolute top-2 right-8 font-display text-8xl" style={{ color: p, opacity: 0.12 }}>
              §
            </span>,
          )}
        </>
      )
    case 'harvest':
      return (
        <>
          {layer({ background: `radial-gradient(circle at 88% 12%, ${s}55, transparent 28%)` })}
          {layer(
            {},
            <svg className="absolute inset-x-0 bottom-0 h-32 w-full" viewBox="0 0 800 130" preserveAspectRatio="none">
              {Array.from({ length: 9 }).map((_, i) => (
                <path key={i} d={`M0 ${130 - i * 11} Q 400 ${100 - i * 14} 800 ${130 - i * 11}`} stroke={i % 2 ? s : p} strokeOpacity="0.3" strokeWidth="2.5" fill="none" />
              ))}
            </svg>,
          )}
          {layer(
            {},
            <svg className="absolute right-10 bottom-6 h-24 w-16 opacity-40" viewBox="0 0 40 80" fill={s}>
              <path d="M20 80 V10" stroke={s} strokeWidth="2" />
              {[12, 22, 32, 42, 52].map((y) => (
                <g key={y}>
                  <ellipse cx="14" cy={y} rx="5" ry="8" transform={`rotate(-30 14 ${y})`} />
                  <ellipse cx="26" cy={y} rx="5" ry="8" transform={`rotate(30 26 ${y})`} />
                </g>
              ))}
            </svg>,
          )}
        </>
      )
    case 'travel':
      return (
        <>
          {layer({ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.2px)', backgroundSize: '18px 18px', opacity: 0.07 })}
          {layer(
            {},
            <svg className="absolute top-0 right-0 h-56 w-[28rem] max-w-full opacity-60" viewBox="0 0 440 220" fill="none">
              <path d="M20 190 C 120 40, 300 20, 420 70" stroke={p} strokeWidth="2.5" strokeDasharray="2 10" strokeLinecap="round" />
              <path d="M60 210 C 160 120, 260 120, 380 170" stroke={s} strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" />
              <circle cx="20" cy="190" r="6" fill={p} />
              <circle cx="420" cy="70" r="6" fill={p} />
              <g transform="translate(300 34) rotate(18)" fill={p}>
                <path d="M0 6 L28 0 L34 6 L28 12 Z M10 6 L4 -8 L10 -8 L20 4 Z M10 6 L4 20 L10 20 L20 8 Z" />
              </g>
            </svg>,
          )}
        </>
      )
  }
}

/** The chapter's artwork across the whole viewport, behind the content. */
export function PageArt({ theme, id, dark }: { theme?: ChapterTheme; id?: string; dark: boolean }) {
  if (!theme) return null
  return (
    <div key={id} className="pointer-events-none fixed inset-0 -z-10 animate-[detail-in_0.9s_ease-out] overflow-hidden text-fg" aria-hidden>
      <ChapterArt theme={theme} dark={dark} />
    </div>
  )
}

export const presetLabel = (theme?: ChapterTheme) => (theme ? presets[theme.preset].label : '')
