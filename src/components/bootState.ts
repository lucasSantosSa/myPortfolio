import { useSyncExternalStore } from 'react'

/**
 * The `whoami` intro's command line (BootIntro.tsx): the text typed so far and whether the
 * caret shows. Null when the intro did not run. After Enter the line stays above the site,
 * which reads as the command's output, until the next reload.
 */
export interface BootLine {
  typed: string
  caret: boolean
}

let line: BootLine | null = null
const listeners = new Set<() => void>()

/** The command line now, outside React */
export const getBootLine = () => line

export function setBootLine(value: BootLine | null) {
  line = value
  listeners.forEach((l) => l())
}

export function useBootLine(): BootLine | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => line,
    () => null,
  )
}

/** The site's own pages, which print on their first visit (the easter eggs are overlays, not routes) */
export const isPortfolioPage = (path: string) => ['/', '/experience', '/projects'].includes(path) || path.startsWith('/projects/')

/** How long one piece of text takes to type: short ones quick, long paragraphs capped */
export const typeMs = (chars: number) => Math.min(450, Math.max(90, chars * 5))
