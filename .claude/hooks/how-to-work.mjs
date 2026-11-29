// Claude Code UserPromptSubmit hook: prints the "How to work" section of CLAUDE.md so it is
// added as context to every message. CLAUDE.md stays the only copy of the procedure.
// Always exits 0: exit 2 would block the message.
import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const file = path.join(root, 'CLAUDE.md')

let section = null
try {
  const lines = readFileSync(file, 'utf8').split('\n')
  const start = lines.findIndex((line) => line.trim() === '## How to work')
  if (start !== -1) {
    const rest = lines.slice(start + 1)
    const end = rest.findIndex((line) => line.startsWith('## '))
    section = lines
      .slice(start, end === -1 ? undefined : start + 1 + end)
      .join('\n')
      .trim()
  }
} catch {
  // Missing or unreadable file: reported below.
}

console.log(
  section
    ? `Before you act on this message, follow the procedure from CLAUDE.md:\n\n${section}`
    : `The procedure hook found no "## How to work" section in ${file}. Tell Lucas.`,
)
