import type { ReactNode } from 'react'

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="container-page pt-14 pb-10 sm:pt-16">
      <h1 className="font-display text-6xl leading-[0.95] font-extrabold [font-stretch:72%] sm:text-[5.5rem]">{title}</h1>
      {children && <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-muted">{children}</p>}
    </header>
  )
}
