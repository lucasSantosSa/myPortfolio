import { PageHeader } from '../components/PageHeader'
import { ProjectTable } from '../components/ProjectBits'
import { projects } from '../content/load'
import { usePageTitle } from '../lib/usePageTitle'

export function Projects() {
  usePageTitle('Projects')
  const current = projects.filter((p) => p.status !== 'archived')
  const archived = projects.filter((p) => p.status === 'archived')

  return (
    <>
      <PageHeader title="Projects">Personal and study projects, all my own code. Client work stays on the timeline.</PageHeader>

      <div className="container-page pb-24">
        <section aria-labelledby="current-heading">
          <h2 id="current-heading" className="mb-3 font-mono text-[13px] text-muted">
            current
          </h2>
          <ProjectTable items={current} />
        </section>

        {archived.length > 0 && (
          <section className="mt-16" aria-labelledby="archive-heading">
            <h2 id="archive-heading" className="mb-1 font-mono text-[13px] text-muted">
              archive
            </h2>
            <p className="mb-3 text-muted">Earlier projects from my freelance and study years.</p>
            <ProjectTable items={archived} />
          </section>
        )}
      </div>
    </>
  )
}
