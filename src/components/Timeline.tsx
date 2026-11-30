import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { sidequestsFor } from '../content/load'
import { compareChronological, type TimelineEntry } from '../content/schema'
import { formatDuration, formatMonth } from '../lib/format'
import { chapterPalette, LogoPlates, PageArt, presetHeading, themeStyle, usePageTheme, useSiteDark } from './chapterThemes'
import { Tags } from './ProjectBits'
import { ChapterQuests } from './Sidequests'

export function entryDates(e: TimelineEntry): string {
  if (!e.start) return e.dateLabel ?? ''
  const dates = `${formatMonth(e.start)} to ${e.end ? formatMonth(e.end) : 'present'} · ${formatDuration(e.start, e.end)}`
  return e.dateLabel ? `${e.dateLabel} · ${dates}` : dates
}

const shortDate = (e: TimelineEntry) => {
  if (!e.start) return (e.dateLabel ?? '').toLowerCase()
  const from = e.start.slice(0, 4)
  const to = e.end ? e.end.slice(0, 4) : 'now'
  return from === to ? from : `${from} to ${to}`
}

/** Full details for one timeline entry. */
export function EntryDetail({ entry, position }: { entry: TimelineEntry; position?: string }) {
  const accent = { color: 'rgb(var(--glow-a))' }
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-mono text-[13px]" style={accent}>
          {position && `${position} · `}
          {entryDates(entry)}
        </p>
        <LogoPlates theme={entry.theme} />
      </div>
      <h2 className={`mt-3 text-3xl leading-tight sm:text-[2.75rem] ${presetHeading(entry.theme) || 'font-display font-bold [font-stretch:80%]'}`} style={accent}>
        {entry.org === 'Independent' ? entry.title : entry.org}
      </h2>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-semibold">
        {entry.org === 'Independent' ? entry.org : entry.title}
        {entry.contract && <span className="chip">contract</span>}
      </p>
      <p className="mt-5 max-w-3xl leading-relaxed">{entry.summary}</p>
      {entry.highlights.length > 0 && (
        <ul className="rule-list mt-5 max-w-3xl text-[15px] leading-relaxed text-muted">
          {entry.highlights.map((h) => (
            <li key={h} className="py-2">
              {h}
            </li>
          ))}
        </ul>
      )}
      {entry.growth && (
        <p className="mt-5 max-w-3xl border-l-2 pl-4 text-[15px] text-muted" style={{ borderColor: 'rgb(var(--glow-a))' }}>
          <span className="mr-2 font-mono text-[13px]" style={accent}>
            growth
          </span>
          {entry.growth}
        </p>
      )}
      <ChapterQuests quests={sidequestsFor(entry.slug)} />
      {entry.stack.length > 0 && (
        <>
          <p className="mt-7 mb-2.5 text-sm font-semibold text-muted">Built with</p>
          <Tags items={entry.stack} />
        </>
      )}
    </div>
  )
}

/** Experience page: a year scale, the chapter list and the selected chapter's details. */
export function ExperienceExplorer({ entries, initial }: { entries: TimelineEntry[]; initial?: string }) {
  const newest = entries[0]?.slug
  const [selected, setSelected] = useState(initial && entries.some((e) => e.slug === initial) ? initial : newest)
  useEffect(() => {
    if (initial && entries.some((e) => e.slug === initial)) setSelected(initial)
  }, [initial, entries])

  const chrono = useMemo(() => [...entries].sort(compareChronological), [entries])
  const entry = entries.find((e) => e.slug === selected)
  const idx = chrono.findIndex((e) => e.slug === selected)
  const dark = useSiteDark()
  usePageTheme(entry?.theme, dark)

  const select = (slug: string, focus = false) => {
    setSelected(slug)
    if (focus) document.querySelector<HTMLElement>(`[data-chapter="${slug}"]`)?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? entries.length - 1 : -1
    if (next < 0 || next >= entries.length) return
    e.preventDefault()
    select(entries[next].slug, true)
  }

  return (
    <div>
      {/* Year scale: one bar per chapter, oldest on the left */}
      <div className="mb-10 flex gap-0.5 overflow-x-auto pb-1" aria-hidden>
        {chrono.map((e) => (
          <button
            key={e.slug}
            type="button"
            tabIndex={-1}
            title={`${e.shortName ?? e.org} · ${shortDate(e)}`}
            onClick={() => setSelected(e.slug)}
            className="h-11 min-w-11 flex-1 rounded-[1px] transition-opacity"
            style={{ background: e.theme ? chapterPalette(e.theme, dark).accent : 'var(--fg)', opacity: e.slug === selected ? 1 : 0.28 }}
          />
        ))}
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-[19rem_1fr] lg:gap-14">
        <ol role="tablist" aria-orientation="vertical" aria-label="Career chapters" className="border-t border-fg">
          {entries.map((e, i) => {
            const isSel = e.slug === selected
            return (
              <li key={e.slug} id={e.slug} className="border-b border-line">
                <button
                  type="button"
                  role="tab"
                  data-chapter={e.slug}
                  aria-selected={isSel}
                  aria-controls="timeline-detail"
                  tabIndex={isSel ? 0 : -1}
                  onClick={() => select(e.slug)}
                  onKeyDown={(ev) => onKey(ev, i)}
                  className="flex min-h-11 w-full items-baseline gap-4 py-2.5 text-left"
                >
                  <span className="w-28 shrink-0 font-mono text-[12.5px] text-muted">{shortDate(e)}</span>
                  <span className={isSel ? 'font-semibold' : 'text-muted hover:text-fg'} style={isSel ? { color: 'rgb(var(--glow-a))' } : undefined}>
                    {e.shortName ?? e.org}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>

        {entry && (
          <section
            id="timeline-detail"
            role="tabpanel"
            aria-live="polite"
            aria-label={`${entry.title}, ${entry.org}`}
            style={themeStyle(entry.theme, dark)}
            className="relative min-w-0 rounded-[2px] border border-fg bg-card p-6 text-fg transition-[background-color,color] duration-300 sm:p-10"
          >
            <PageArt theme={entry.theme} id={`art-${entry.slug}`} dark={dark} />
            <div key={entry.slug} className="relative animate-[detail-in_0.2s_ease-out]">
              <EntryDetail entry={entry} position={`Chapter ${idx + 1} of ${chrono.length}`} />
            </div>
            <div className="relative mt-8 flex flex-wrap gap-3">
              <button type="button" className="btn-ghost" disabled={idx <= 0} onClick={() => setSelected(chrono[idx - 1].slug)}>
                Earlier chapter
              </button>
              <button
                type="button"
                className="btn min-h-11 px-[18px] font-semibold disabled:opacity-40"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                disabled={idx >= chrono.length - 1}
                onClick={() => setSelected(chrono[idx + 1].slug)}
              >
                Later chapter
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
