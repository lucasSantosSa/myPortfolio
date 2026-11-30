import type { ReactElement } from 'react'
import type { Sidequest } from '../content/schema'

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const questIcons: Record<Sidequest['icon'], ReactElement> = {
  gamepad: (
    <svg viewBox="0 0 24 24" {...s}>
      <path d="M6 9h12a4 4 0 0 1 3.9 4.8l-.8 3.7a2 2 0 0 1-3.5.8L15.5 16h-7l-2.1 2.3a2 2 0 0 1-3.5-.8l-.8-3.7A4 4 0 0 1 6 9z" />
      <path d="M8 11.5v3M6.5 13h3" />
      <circle cx="15.5" cy="12" r=".6" fill="currentColor" />
      <circle cx="17.5" cy="14" r=".6" fill="currentColor" />
    </svg>
  ),
  chip: (
    <svg viewBox="0 0 24 24" {...s}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  ),
  guitar: (
    <svg viewBox="0 0 24 24" {...s}>
      <path d="M20.5 3.5l-6 6" />
      <path d="M19 2l3 3" />
      <path d="M13.5 10.5a3.5 3.5 0 0 0-5 0l-.5.5a3 3 0 0 1-2 1 3.5 3.5 0 0 0-2.4 6 3.5 3.5 0 0 0 6-2.4 3 3 0 0 1 1-2l.5-.5a3.5 3.5 0 0 0 0-5" />
      <circle cx="9" cy="15" r="1.2" />
    </svg>
  ),
  drums: (
    <svg viewBox="0 0 24 24" {...s}>
      <ellipse cx="12" cy="11" rx="8" ry="3" />
      <path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      <path d="M4 12l8 7 8-7M3 3l7 6M21 3l-7 6" />
    </svg>
  ),
  galaxy: (
    <svg viewBox="0 0 24 24" {...s}>
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <path d="M12 12c4-1 6.5 1.5 5.5 4.5S11 20 8 17.5 5.5 9 9.5 6.5 18.5 5 19.5 9" />
      <path d="M12 12c-3 .8-4.2-1.2-3.4-3.2" />
      <path d="M4 4l.01 0M20 20l.01 0M4 19l.01 0" strokeWidth="2.6" />
    </svg>
  ),
  atom: (
    <svg viewBox="0 0 24 24" {...s}>
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <ellipse cx="12" cy="12" rx="10" ry="4" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
    </svg>
  ),
  rocket: (
    <svg viewBox="0 0 24 24" {...s}>
      <path d="M12 2c3 2 5 6 5 10l-2 5H9l-2-5c0-4 2-8 5-10z" />
      <circle cx="12" cy="10" r="2" />
      <path d="M9 17l-3 3 1-5M15 17l3 3-1-5M10.5 20.5L12 23l1.5-2.5" />
    </svg>
  ),
  spider: (
    <svg viewBox="0 0 24 24" {...s}>
      <ellipse cx="12" cy="14" rx="2.6" ry="3.6" />
      <circle cx="12" cy="8.6" r="1.8" />
      <path d="M9.6 12.5L5 9.5 3 4M9.4 14.5L4 14l-2 3M9.8 16.5L6 20l-1 3M14.4 12.5L19 9.5 21 4M14.6 14.5L20 14l2 3M14.2 16.5L18 20l1 3" />
    </svg>
  ),
  star: (
    <svg viewBox="0 0 24 24" {...s}>
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  ),
}

/** Compact badges for the quests tied to one timeline chapter. */
export function ChapterQuests({ quests }: { quests: Sidequest[] }) {
  if (!quests.length) return null
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <span className="font-mono text-[12px] text-muted">side quests:</span>
      {quests.map((q) => (
        <span key={q.slug} className="chip inline-flex items-center gap-1.5" title={q.blurb}>
          <span className="h-3.5 w-3.5" aria-hidden>
            {questIcons[q.icon]}
          </span>
          {q.title}
        </span>
      ))}
    </div>
  )
}
