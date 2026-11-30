import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link, useParams } from 'react-router'
import { ProjectActivityPanel } from '../components/Activity'
import { MediaGallery } from '../components/MediaGallery'
import { activityFor } from '../content/activity'
import { Reveal } from '../components/motion'
import { categoryLabels, ProjectTable, StatusBadge, Tags } from '../components/ProjectBits'
import { projectBySlug, projects } from '../content/load'
import { formatMonth } from '../lib/format'
import { usePageTitle } from '../lib/usePageTitle'
import { NotFound } from './NotFound'

export function ProjectDetail() {
  const { slug = '' } = useParams()
  const project = projectBySlug(slug)
  usePageTitle(project?.title ?? 'Not found')
  if (!project) return <NotFound />
  const more = projects.filter((p) => p.slug !== project.slug && p.status !== 'archived' && p.category === project.category).slice(0, 2)

  return (
    <article>
      <header className="pt-12 pb-10 sm:pt-14">
        <div className="container-page max-w-4xl">
          <Reveal>
            <Link to="/projects" viewTransition className="font-mono text-[13px] text-muted hover:text-fg hover:underline">
              cd ../projects
            </Link>
          </Reveal>
          <Reveal delay={80}>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <p className="font-mono text-[13px] text-muted">{categoryLabels[project.category]}</p>
              <StatusBadge status={project.status} />
              {project.period && (
                <span className="font-mono text-[13px] text-muted">
                  {formatMonth(project.period.start)} to {project.period.end ? formatMonth(project.period.end) : 'present'}
                </span>
              )}
            </div>
            <h1 className="mt-4 font-display text-5xl leading-[0.95] font-extrabold [font-stretch:72%] sm:text-7xl">{project.title}</h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-5 text-xl leading-relaxed text-muted">{project.summary}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {project.demoUrl && (
                <a href={project.demoUrl} target="_blank" rel="noreferrer" className="btn-primary">
                  Live demo
                </a>
              )}
              {project.repo?.visibility === 'public' && (
                <a href={project.repo.url} target="_blank" rel="noreferrer" className="btn-ghost">
                  Source on GitHub
                </a>
              )}
              {project.repo?.visibility === 'private' && <span className="font-mono text-[13px] text-muted">private repo</span>}
            </div>
          </Reveal>
        </div>
      </header>

      <div className="container-page max-w-4xl pb-24">
        <Reveal className="mt-10">
          <MediaGallery media={project.media} />
          {project.media.length === 0 && project.status === 'coming-soon' && (
            <div className="grid place-items-center rounded-[2px] border border-dashed border-line p-12 text-center text-sm text-muted">Screenshots and a live demo are on the way.</div>
          )}
        </Reveal>

        {activityFor(project.slug) && (
          <Reveal className="mt-10">
            <ProjectActivityPanel activity={activityFor(project.slug)!} />
          </Reveal>
        )}

        <div className="mt-12 grid gap-12 md:grid-cols-[1fr_14rem]">
          {project.description ? (
            <Reveal className="prose-lite text-lg text-fg/85">
              <Markdown remarkPlugins={[remarkGfm]}>{project.description}</Markdown>
            </Reveal>
          ) : (
            <div />
          )}
          <Reveal delay={120}>
            <aside className="md:sticky md:top-28">
              <h2 className="text-sm font-semibold text-muted">Built with</h2>
              <div className="mt-3">
                <Tags items={project.stack} />
              </div>
            </aside>
          </Reveal>
        </div>

        {more.length > 0 && (
          <section className="mt-24" aria-labelledby="more-heading">
            <Reveal>
              <h2 id="more-heading" className="font-display text-3xl font-bold [font-stretch:80%]">
                More like this
              </h2>
            </Reveal>
            <div className="mt-6">
              <ProjectTable items={more} />
            </div>
          </section>
        )}
      </div>
    </article>
  )
}
