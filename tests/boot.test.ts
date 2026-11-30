import { describe, expect, it } from 'vitest'
import { getBootLine, isPortfolioPage, setBootLine, typeMs } from '../src/components/bootState'

describe('boot intro', () => {
  it('prints the portfolio pages on their first visit, not other routes', () => {
    for (const path of ['/', '/experience', '/projects', '/projects/applybot']) expect(isPortfolioPage(path)).toBe(true)
    for (const path of ['/admin', '/contact', '/projectsx']) expect(isPortfolioPage(path)).toBe(false)
  })

  it('types short text quickly and caps long paragraphs', () => {
    expect(typeMs(1)).toBe(90)
    expect(typeMs(40)).toBe(200)
    expect(typeMs(5000)).toBe(450)
  })

  it('keeps the command line it was given', () => {
    setBootLine({ typed: 'who', caret: true })
    expect(getBootLine()).toEqual({ typed: 'who', caret: true })
    setBootLine(null)
    expect(getBootLine()).toBeNull()
  })
})
