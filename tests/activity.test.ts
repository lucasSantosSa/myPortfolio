import { describe, expect, it } from 'vitest'
import { activityIsConsistent } from '../src/components/Activity'
import type { GithubCalendar } from '../src/content/activity'

const DAY = 86_400_000

/** A calendar ending on `end` where each of the last 12 weeks gets one commit if listed in `activeWeeks`. */
function calendar(end: string, activeWeeks: number[], syncedAt = end): GithubCalendar {
  const last = new Date(`${end}T00:00:00Z`).getTime()
  const days = Array.from({ length: 84 }, (_, i) => {
    const t = last - (83 - i) * DAY
    const week = Math.floor((83 - i) / 7)
    const date = new Date(t).toISOString().slice(0, 10)
    return { date, count: activeWeeks.includes(week) && (83 - i) % 7 === 3 ? 2 : 0 }
  })
  return { user: 'someone', total: 0, activeDays: 0, syncedAt, days }
}

const all = Array.from({ length: 12 }, (_, i) => i)

describe('activityIsConsistent', () => {
  it('shows the grid when every recent week has commits and the sync is fresh', () => {
    expect(activityIsConsistent(calendar('2026-11-20', all), new Date('2026-11-29T00:00:00Z'))).toBe(true)
  })

  it('needs at least 9 of the last 12 weeks', () => {
    const now = new Date('2026-11-29T00:00:00Z')
    expect(activityIsConsistent(calendar('2026-11-20', all.slice(0, 9)), now)).toBe(true)
    expect(activityIsConsistent(calendar('2026-11-20', all.slice(0, 8)), now)).toBe(false)
  })

  it('hides the grid when the data is more than 30 days old', () => {
    expect(activityIsConsistent(calendar('2026-10-15', all), new Date('2026-11-29T00:00:00Z'))).toBe(false)
  })

  it('hides the grid when there is no data', () => {
    expect(activityIsConsistent({ user: 'x', total: 0, activeDays: 0, syncedAt: '2026-11-28', days: [] }, new Date('2026-11-29'))).toBe(false)
  })
})
