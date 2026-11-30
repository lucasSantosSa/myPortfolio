import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EGG_COMMANDS, HELP_LINES } from '../src/cursor/help'

describe(':help and the easter-egg commands', () => {
  it('keeps the help file within its 78-column text width', () => {
    for (const line of HELP_LINES) expect(line.length, line).toBeLessThanOrEqual(78)
  })

  it('names every egg command the way Vim allows user commands (capital first)', () => {
    for (const cmd of Object.keys(EGG_COMMANDS)) expect(cmd).toMatch(/^[A-Z][A-Za-z]*$/)
  })

  it('documents every egg command in :help', () => {
    const help = HELP_LINES.join('\n')
    for (const cmd of Object.keys(EGG_COMMANDS)) expect(help).toContain(`:${cmd}`)
  })

  it('has a scene listening for every egg the commands start', () => {
    const sources = ['src/components/SpiderSense.tsx', 'src/components/ClaudeEgg.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n')
    for (const scene of new Set(Object.values(EGG_COMMANDS))) expect(sources).toContain(`'${scene}'`)
  })
})
