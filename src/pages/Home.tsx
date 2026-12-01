import { Link } from 'react-router'
import { activityIsConsistent, ContributionCalendar } from '../components/Activity'
import { ContactForm } from '../components/ContactForm'
import { githubCalendar } from '../content/activity'
import { projects, site, timeline } from '../content/load'
import type { TimelineEntry } from '../content/schema'
import { ProjectTable } from '../components/ProjectBits'
import { asset, formatMonth } from '../lib/format'
import { usePageTitle } from '../lib/usePageTitle'

/** Section title: a condensed heading with an optional mono note beside it. */
function SectionHead({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-b border-ink pb-3">
      <h2 id={id} className="font-display text-3xl font-bold tracking-tight [font-stretch:80%] sm:text-4xl">
        {title}
      </h2>
      {children && <div className="font-mono text-[13px] text-muted">{children}</div>}
    </div>
  )
}

/** The jobs the hero leads with, most responsibility first; any other job given a hero line follows */
const HERO_ORDER = ['dla-piper', 'hensall', 'iseatz']
const heroJobs = timeline
  .filter((t) => t.heroLine)
  .sort((a, b) => (HERO_ORDER.indexOf(a.slug) + 1 || 99) - (HERO_ORDER.indexOf(b.slug) + 1 || 99))

const titleBlock = [
  { k: 'role', v: site.role },
  { k: 'years shipping', v: '6+' },
  { k: 'stack', v: 'React · Node.js · TypeScript · PostgreSQL' },
  { k: 'based in', v: 'Belo Horizonte, BR · GMT-3' },
  { k: 'languages', v: 'English, Portuguese (native)' },
  { k: 'sheet', v: '01 of 03 · rev 2026.11' },
]

function Hero() {
  const [first, ...rest] = site.name.split(' ')
  return (
    <section className="container-page grid gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-[1.45fr_1fr] lg:gap-16" aria-labelledby="hero-heading">
      <div>
        <p className="font-mono text-[13px] text-muted">Belo Horizonte, Brazil · GMT-3, works US hours · remote B2B / contractor</p>
        <h1 id="hero-heading" className="mt-6 font-display text-[4.5rem] leading-[0.86] font-extrabold tracking-[-0.01em] [font-stretch:72%] sm:text-[7rem] lg:text-[8.5rem]">
          {first}
          <br />
          {rest.join(' ')}
        </h1>
        <p className="mt-7 max-w-xl text-xl leading-snug">{site.tagline}</p>

        <dl className="rule-list mt-9 max-w-2xl">
          {heroJobs.map((t) => (
            <div key={t.slug} className="grid gap-1 py-3.5 sm:grid-cols-[9rem_1fr] sm:gap-6">
              <dt className="font-mono text-[13px]">
                <Link to={`/experience#${t.slug}`} viewTransition className="text-accent-500 hover:underline dark:text-accent-400">
                  {t.org}
                </Link>
              </dt>
              <dd className="leading-relaxed text-muted">{t.heroLine}</dd>
            </div>
          ))}
          <div className="grid gap-1 py-3.5 sm:grid-cols-[9rem_1fr] sm:gap-6">
            <dt className="font-mono text-[13px]">
              <Link to="/#work" className="text-accent-500 hover:underline dark:text-accent-400">
                2020 to 2023
              </Link>
            </dt>
            <dd className="leading-relaxed text-muted">Developer at Red Ventures, Fresh Tracks Canada, Olhar 180 and MAXIMA.</dd>
          </div>
        </dl>

        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link to="/projects" viewTransition className="btn-primary">
            See projects
          </Link>
          <a href={asset(site.cv)} className="btn-ghost" download>
            Download CV <span className="font-mono text-[12px] text-muted">(PDF, 2 pages)</span>
          </a>
          <a className="btn-ghost" href={site.socials.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="btn-ghost" href={site.socials.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
        </div>
      </div>

      <figure className="mx-auto w-full max-w-sm lg:mx-0 lg:max-w-none">
        <div className="border border-ink" data-nvim-card>
          <img
            src={asset('/media/profile/me-960.webp')}
            srcSet={`${asset('/media/profile/me-480.webp')} 480w, ${asset('/media/profile/me-960.webp')} 960w`}
            sizes="(min-width: 1024px) 420px, 384px"
            alt={`Portrait of ${site.name}`}
            className="block w-full grayscale"
            width={960}
            height={1122}
            fetchPriority="high"
          />
          <table className="w-full border-t border-ink font-mono text-[12px]">
            <tbody>
              {titleBlock.map((r) => (
                <tr key={r.k} className="border-b border-line last:border-b-0">
                  <th scope="row" className="w-[38%] border-r border-line px-3 py-1.5 text-left font-normal text-muted">
                    {r.k}
                  </th>
                  <td className="px-3 py-1.5">{r.v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <figcaption className="mt-2 font-mono text-[12px] text-muted">Title block borrowed from my AutoCAD drafting days.</figcaption>
      </figure>
    </section>
  )
}

const range = (t: TimelineEntry) => {
  if (!t.start) return t.dateLabel ?? ''
  const end = t.end ? formatMonth(t.end) : 'present'
  return `${formatMonth(t.start)} to ${end}`
}

function Job({ entry, contractNote }: { entry: TimelineEntry; contractNote?: boolean }) {
  // "Freelance and studies" has no employer, so its title reads as the organisation
  const independent = entry.org === 'Independent'
  const org = independent ? entry.title : entry.org
  const role = independent ? entry.org : `${entry.title}${contractNote && entry.contract ? ' (contract)' : ''}`
  return (
    <li className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr] sm:gap-6">
      <p className="font-mono text-[13px] text-muted">{range(entry)}</p>
      <div>
        <h3 className="font-semibold">
          <Link to={`/experience#${entry.slug}`} viewTransition className="hover:underline">
            {org}
          </Link>{' '}
          <span className="font-normal text-muted">{role}</span>
        </h3>
        <p className="mt-1 max-w-2xl leading-relaxed">{entry.brief ?? entry.summary}</p>
        {entry.stack.length > 0 && <p className="mt-1.5 font-mono text-[12px] text-muted">{entry.stack.slice(0, 5).join(' · ')}</p>}
      </div>
    </li>
  )
}

/** Software jobs only; earlier chapters live on the Experience page. */
function Work() {
  const jobs = timeline.filter((t) => t.brief)
  const viaBairesDev = jobs.filter((t) => t.kind === 'work' && (t.start ?? '') >= '2023-05')
  const before = jobs.filter((t) => !viaBairesDev.includes(t))
  return (
    <section id="work" className="container-page scroll-mt-20 py-16" aria-labelledby="work-heading">
      <SectionHead id="work-heading" title="Work">
        <Link to="/experience" viewTransition className="underline-offset-4 hover:text-fg hover:underline">
          Full timeline, back to my first HTML at age 10
        </Link>
      </SectionHead>
      <p className="mt-6 font-mono text-[13px] text-muted">BairesDev · contract software engineer, placed with US and Canadian clients · May 2023 to Nov 2026</p>
      <ul className="rule-list mt-2 border-l border-line pl-4 sm:pl-6">
        {viaBairesDev.map((t) => (
          <Job key={t.slug} entry={t} />
        ))}
      </ul>
      <ul className="rule-list mt-6">
        {before.map((t) => (
          <Job key={t.slug} entry={t} contractNote />
        ))}
      </ul>
    </section>
  )
}

function Projects() {
  const featured = projects.find((p) => p.slug === 'ufop-dashboards')
  const shot = featured?.media.find((m) => m.type === 'image')
  return (
    <section className="container-page py-16" aria-labelledby="projects-heading">
      <SectionHead id="projects-heading" title="Projects">
        Personal and study projects, all my own code. Client work stays on the timeline.
      </SectionHead>

      {featured && shot && (
        <article className="mt-8 grid gap-6 border border-line bg-card p-4 sm:p-5 md:grid-cols-[1.4fr_1fr] md:items-center">
          <img src={asset(shot.src)} alt={shot.alt} loading="lazy" className="block w-full border border-line" />
          <div>
            <h3 className="font-display text-2xl font-bold [font-stretch:80%]">
              <Link to={`/projects/${featured.slug}`} viewTransition className="hover:underline">
                {featured.title}
              </Link>
            </h3>
            <p className="mt-2 leading-relaxed text-muted">{featured.summary}</p>
            <p className="mt-3 font-mono text-[12px] text-muted">{featured.stack.join(' · ')}</p>
            {featured.repo?.visibility === 'public' && (
              <a href={featured.repo.url} target="_blank" rel="noreferrer" className="mt-4 inline-block font-mono text-[13px] underline underline-offset-2 hover:text-accent-500">
                Source on GitHub
              </a>
            )}
          </div>
        </article>
      )}

      <div className="mt-8">
        <ProjectTable items={projects.slice(0, 7)} />
      </div>
      <p className="mt-4">
        <Link to="/projects" viewTransition className="font-mono text-[13px] underline underline-offset-2 hover:text-accent-500">
          All {projects.length} projects
        </Link>
      </p>
    </section>
  )
}

const quests = [
  { title: 'Player One', blurb: 'Video games got me writing HTML and C++ at 10.' },
  { title: 'Music', blurb: 'Guitar and drums, mostly rock and roll.' },
  { title: 'Quantum Fields', blurb: 'Self-studying quantum field theory, starting with QCD.' },
  { title: 'Spider-Man', blurb: 'Favorite superhero. There is an easter egg.' },
]

export function Home() {
  usePageTitle()
  const calendar = githubCalendar && activityIsConsistent(githubCalendar) ? githubCalendar : undefined

  return (
    <>
      <Hero />
      <Work />
      <Projects />

      {calendar && (
        <section className="container-page py-16" aria-labelledby="activity-heading">
          <SectionHead id="activity-heading" title="Commit activity" />
          <div className="mt-6">
            <ContributionCalendar calendar={calendar} />
          </div>
        </section>
      )}

      <section className="container-page py-16" aria-labelledby="quests-heading">
        <SectionHead id="quests-heading" title="Side quests" />
        <ul className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {quests.map((q) => (
            <li key={q.title} className="border-t border-line pt-3">
              <h3 className="font-semibold">{q.title}</h3>
              <p className="mt-1 text-[15px] leading-snug text-muted">{q.blurb}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="contact" className="dark mt-8 scroll-mt-16 border-y border-line bg-bg py-16 text-fg" aria-labelledby="contact-heading">
        <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="contact-heading" className="font-display text-4xl font-bold tracking-tight [font-stretch:80%] sm:text-5xl">
              Get in touch
            </h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-muted">Open to remote B2B and contractor roles. Messages reach my email and WhatsApp.</p>
            <p className="mt-6 font-mono text-[14px]">
              <a href={`mailto:${site.contact.email}`} className="underline underline-offset-4 hover:text-accent-400">
                {site.contact.email}
              </a>
            </p>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  )
}
