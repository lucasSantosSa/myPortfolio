import { describe, expect, it } from 'vitest'
import { deleteDuration, editSize, remainingAt } from '../src/cursor/ghost'

describe('the pretend edit deleting itself', () => {
  it('takes 2 s for a full edit, 1 s under 25 characters and half a second under 5', () => {
    expect(deleteDuration(50)).toBe(2000)
    expect(deleteDuration(25)).toBe(2000)
    expect(deleteDuration(24)).toBe(1000)
    expect(deleteDuration(5)).toBe(1000)
    expect(deleteDuration(4)).toBe(500)
  })

  it('deletes on a ramp: slow at first, everything gone at the end', () => {
    expect(remainingAt(50, 0)).toBe(50)
    expect(remainingAt(50, 1000)).toBeGreaterThan(25) // under half deleted at half time
    expect(remainingAt(50, 2000)).toBe(0)
    expect(remainingAt(3, 500)).toBe(0)
  })
})

describe('the size of the pretend edit', () => {
  it('counts typed characters (new lines too) and deleted ones alike', () => {
    expect(editSize({ typed: 'ab\nc'.length, cutBefore: 3, cutAfter: 2 })).toBe(9)
  })
})
