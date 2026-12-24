import { Link, useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { sectionOf } from '../lib/nav'

interface PageLayoutProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}

// The other pages of the same sidebar entry
const SectionTabs = () => {
  const pathname = useLocation({ select: (location) => location.pathname })
  const section = sectionOf(pathname)
  if (!section) return null

  return (
    <nav
      aria-label={section.label()}
      className="mb-6 flex gap-1 overflow-x-auto border-b"
    >
      {section.pages.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className="-mb-px flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-foreground data-[status=active]:text-foreground"
        >
          <Icon className="hidden size-4 sm:block" />
          {label()}
        </Link>
      ))}
    </nav>
  )
}

export const PageLayout = ({
  title,
  description,
  actions,
  children,
}: PageLayoutProps) => (
  <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
    <SectionTabs />
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        {description && (
          <div className="mt-1 text-sm text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      {actions}
    </div>
    <div className="ui-stagger flex flex-col gap-6">{children}</div>
  </main>
)
