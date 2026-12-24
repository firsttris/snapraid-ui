import type { ReactNode } from 'react'
import { Card } from '../ui/card'
import { Switch } from '../ui/switch'

export const fieldClass = 'flex flex-col gap-2'

export const hintClass = 'text-xs text-muted-foreground'

export function SectionCard({
  icon,
  iconClass,
  title,
  badge,
  description,
  enabled,
  onToggle,
  children,
}: {
  icon: ReactNode
  iconClass: string
  title: string
  badge?: ReactNode
  description: string
  enabled: boolean
  onToggle: (enabled: boolean) => void
  children: ReactNode
}) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center gap-4 px-5 py-4">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-5 ${iconClass}`}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{title}</h3>
            {badge}
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={onToggle}
          aria-label={title}
        />
      </div>
      {enabled && (
        <div className="ui-fade-in flex flex-col gap-4 border-t bg-muted/50 px-5 py-4">
          {children}
        </div>
      )}
    </Card>
  )
}
