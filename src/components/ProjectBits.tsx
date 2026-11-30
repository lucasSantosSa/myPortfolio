import { Link } from 'react-router'
import type { Project } from '../content/schema'

export const categoryLabels: Record<Project['category'], string> = {
  web: 'Web apps',
  ai: 'AI',
  tools: 'Tools & automation',
  systems: 'Systems',
  showcase: 'Showcase',
}

const statusText: Record<Project['status'], string> = { live: 'live', 'in-progress': 'in progress', 'coming-soon': 'coming soon', archived: 'archived' }

function CodeCell({ project }: { project: Project }) {
  if (project.repo?.visibility === 'public')
    return (
      <a href={project.repo.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent-500">
        GitHub
      </a>
    )
  if (project.repo) return <span className="text-muted">private repo</span>
  return <span className="text-muted">not published</span>
}

/** Ruled table of projects, used on Home and on the Projects page. */
export function ProjectTable({ items }: { items: Project[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-[15px]">
        <thead className="font-mono text-[12px] text-muted">
          <tr className="border-b border-ink">
            <th scope="col" className="py-2 pr-4 font-normal">Project</th>
            <th scope="col" className="py-2 pr-4 font-normal">What it does</th>
            <th scope="col" className="py-2 pr-4 font-normal">Stack</th>
            <th scope="col" className="py-2 pr-4 font-normal">Status</th>
            <th scope="col" className="py-2 font-normal">Code</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.slug} className="border-b border-line align-top">
              <th scope="row" className="py-3 pr-4 font-semibold whitespace-nowrap">
                <Link to={`/projects/${p.slug}`} viewTransition className="hover:underline">
                  {p.title}
                </Link>
              </th>
              <td className="py-3 pr-4 leading-snug text-muted">{p.summary}</td>
              <td className="py-3 pr-4 font-mono text-[12px] text-muted">{p.stack.slice(0, 3).join(' · ')}</td>
              <td className="py-3 pr-4 font-mono text-[12px] whitespace-nowrap">{statusText[p.status]}</td>
              <td className="py-3 font-mono text-[12px] whitespace-nowrap">
                <CodeCell project={p} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function StatusBadge({ status }: { status: Project['status'] }) {
  return <span className="chip">{statusText[status]}</span>
}

export function Tags({ items, limit }: { items: string[]; limit?: number }) {
  const shown = limit ? items.slice(0, limit) : items
  const rest = limit ? items.length - shown.length : 0
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Technologies">
      {shown.map((t) => (
        <li key={t} className="chip">
          {t}
        </li>
      ))}
      {rest > 0 && <li className="px-1 py-0.5 font-mono text-[11px] text-muted">+{rest}</li>}
    </ul>
  )
}
