import { describe, expect, it } from 'vitest'
import { boxCorners, planSmear, smearAt } from '../src/cursor/smear'
import { wordAround } from '../src/cursor/dom'
import { createCursorStore, cursorReducer, initialCursor, type CursorPos } from '../src/cursor/state'

const pos = (offset: number): CursorPos => ({ node: document.createTextNode('hello world'), offset })

describe('cursor state machine', () => {
  it('ignores single clicks in the starting state', () => {
    expect(cursorReducer(initialCursor, { type: 'click', pos: pos(1) })).toBe(initialCursor)
  })

  it('ignores an empty selection in the starting state', () => {
    expect(cursorReducer(initialCursor, { type: 'select', collapsed: true })).toBe(initialCursor)
  })

  it('unlocks on the first real selection and lands on its moving end', () => {
    const p = pos(4)
    const s = cursorReducer(initialCursor, { type: 'select', collapsed: false, pos: p })
    expect(s).toEqual({ mode: 'live', pos: p, visual: true })
  })

  it('moves on click once live, and leaves visual mode', () => {
    const live = cursorReducer(initialCursor, { type: 'select', collapsed: false, pos: pos(4) })
    const p = pos(7)
    expect(cursorReducer(live, { type: 'click', pos: p })).toEqual({ mode: 'live', pos: p, visual: false })
  })

  it('relocates only when live', () => {
    expect(cursorReducer(initialCursor, { type: 'relocate', pos: pos(0) })).toBe(initialCursor)
  })

  it('store notifies only on real changes', () => {
    const store = createCursorStore()
    let calls = 0
    store.subscribe(() => calls++)
    store.dispatch({ type: 'click', pos: pos(1) })
    expect(calls).toBe(0)
    store.dispatch({ type: 'select', collapsed: false, pos: pos(2) })
    expect(calls).toBe(1)
    expect(store.get().mode).toBe('live')
  })
})

describe('Neovide-style smear', () => {
  const a = { left: 0, top: 0, width: 10, height: 20 }
  const b = { left: 200, top: 0, width: 10, height: 20 }

  it('leading corners arrive before trailing ones', () => {
    const plan = planSmear(boxCorners(a), b)
    // moving right: corners 1 and 2 (right side) lead, 0 and 3 trail
    expect(plan[1].duration).toBeLessThan(plan[0].duration)
    expect(plan[2].duration).toBeLessThan(plan[3].duration)
    const mid = smearAt(plan, plan[1].duration)
    expect(mid.done).toBe(false)
    expect(mid.points[1].x).toBeCloseTo(210)
    expect(mid.points[0].x).toBeLessThan(200)
  })

  it('ends exactly on the target cell', () => {
    const plan = planSmear(boxCorners(a), b)
    const end = smearAt(plan, 1000)
    expect(end.done).toBe(true)
    expect(end.points).toEqual(boxCorners(b))
  })
})

describe('wordAround', () => {
  it('spans the word the cursor is on', () => {
    expect(wordAround('hello brave world', 8)).toEqual({ start: 6, end: 11 })
  })
  it('spans the whole run of spaces when on a space', () => {
    expect(wordAround('a   b', 2)).toEqual({ start: 1, end: 4 })
  })
  it('stops at the ends of the text', () => {
    expect(wordAround('word', 0)).toEqual({ start: 0, end: 4 })
  })
})

describe('object selection', () => {
  const img = () => document.createElement('img')
  const live = cursorReducer(initialCursor, { type: 'select', collapsed: false, pos: pos(1) })
  it('ignores objects in the starting state', () => {
    expect(cursorReducer(initialCursor, { type: 'object', el: img() })).toBe(initialCursor)
  })
  it('selects an object, and a text click or empty click lets it go', () => {
    const el = img()
    const picked = cursorReducer(live, { type: 'object', el })
    expect(picked.object).toBe(el)
    expect(picked.visual).toBe(false)
    expect(cursorReducer(picked, { type: 'click', pos: pos(3) }).object).toBeUndefined()
    expect(cursorReducer(picked, { type: 'object' }).object).toBeUndefined()
  })
})

describe('reset', () => {
  it('puts a live cursor back in the starting state', () => {
    const live = cursorReducer(initialCursor, { type: 'select', collapsed: false, pos: pos(1) })
    expect(cursorReducer(live, { type: 'reset' })).toEqual(initialCursor)
  })
})
