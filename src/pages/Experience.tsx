import { useLocation } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { ExperienceExplorer } from '../components/Timeline'
import { timeline } from '../content/load'
import { usePageTitle } from '../lib/usePageTitle'

export function Experience() {
  usePageTitle('Experience')
  const { hash } = useLocation()
  return (
    <>
      <PageHeader title="Experience">
        {timeline.length} chapters, from my first HTML at 10 to senior full-stack work. Pick one and the page takes on that chapter's colours and type.
      </PageHeader>
      <div className="container-page pb-24">
        <ExperienceExplorer entries={timeline} initial={hash ? decodeURIComponent(hash.slice(1)) : undefined} />
      </div>
    </>
  )
}
