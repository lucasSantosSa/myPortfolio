import { describe, expect, it } from 'vitest'
import { chapterPalette, contrast, readableOn } from '../src/components/chapterThemes'
import { chapterPresets } from '../src/content/schema'
import { timeline } from '../src/content/load'

describe('chapter themes follow light and dark', () => {
  for (const preset of chapterPresets) {
    for (const dark of [false, true]) {
      it(`${preset} ${dark ? 'dark' : 'light'} surface is readable`, () => {
        const { surface } = chapterPalette({ preset, primary: '#888888', secondary: '#888888', logos: [] }, dark)
        expect(contrast(surface.fg, surface.bg)).toBeGreaterThanOrEqual(7)
        expect(contrast(surface.muted, surface.bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(surface.muted, surface.card)).toBeGreaterThanOrEqual(4.5)
        // the dark surface really is darker than the light one
        const other = chapterPalette({ preset, primary: '#888888', secondary: '#888888', logos: [] }, !dark).surface
        expect(contrast(surface.bg, '#000000') < contrast(other.bg, '#000000')).toBe(dark)
      })
    }
  }

  for (const entry of timeline.filter((t) => t.theme)) {
    it(`${entry.slug} accent reads as text and as a button in both themes`, () => {
      for (const dark of [false, true]) {
        const p = chapterPalette(entry.theme!, dark)
        expect(contrast(p.accent, p.surface.card)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.accent, p.surface.bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.onAccent, p.fill)).toBeGreaterThanOrEqual(4.5)
      }
    })
  }

  it('readableOn leaves a colour alone when it already contrasts', () => {
    expect(readableOn('#000000', '#ffffff')).toBe('#000000')
  })
})
