import type { LastRuns, Schedule } from '@shared/types'
import { Link } from '@tanstack/react-router'
import { Check, Circle, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useNotificationSettings, useSession } from '../hooks/queries'
import { cn } from '../lib/utils'
import * as m from '../paraglide/messages'
import { Button } from './ui/button'
import { Card } from './ui/card'

const HIDDEN_KEY = 'snapraid-ui-checklist-hidden'
const LOGIN_DOCS =
  'https://firsttris.github.io/snapraid-ui/security.html#built-in-login'

const readHidden = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
  } catch {
    return []
  }
}

/** Whether schedules keep the array synced and scrubbed, in one routine or two */
export const hasProtectionSchedule = (
  schedules: Pick<Schedule, 'enabled' | 'command' | 'scrubAfter'>[],
) => {
  const active = schedules.filter((schedule) => schedule.enabled)
  return (
    active.some((schedule) => schedule.command === 'sync') &&
    active.some(
      (schedule) => schedule.command === 'scrub' || !!schedule.scrubAfter,
    )
  )
}

interface ProtectionChecklistProps {
  configPath: string
  schedules: Schedule[] | undefined // Of this array
  lastRuns: LastRuns | undefined
}

/**
 * What is still missing after the first sync, until it is done or hidden
 */
export const ProtectionChecklist = ({
  configPath,
  schedules,
  lastRuns,
}: ProtectionChecklistProps) => {
  const { data: notifications } = useNotificationSettings()
  const { data: session } = useSession()
  const [hidden, setHidden] = useState(readHidden)

  // The dashboard itself leads to the first sync
  if (!schedules || !notifications || !session || !lastRuns?.sync) return null
  if (hidden.includes(configPath)) return null

  const items: Array<{
    id: string
    done: boolean
    title: string
    description: string
    action: ReactNode
  }> = [
    {
      id: 'schedule',
      done: hasProtectionSchedule(schedules),
      title: m.checklist_schedule(),
      description: m.checklist_schedule_desc(),
      action: <Link to="/schedules">{m.checklist_schedule_action()}</Link>,
    },
    {
      id: 'notify',
      done:
        notifications.email.enabled ||
        notifications.ntfy.enabled ||
        notifications.webhook.enabled,
      title: m.checklist_notify(),
      description: m.checklist_notify_desc(),
      action: <Link to="/notifications">{m.checklist_notify_action()}</Link>,
    },
    {
      id: 'login',
      done: session.enabled,
      title: m.checklist_login(),
      description: m.checklist_login_desc(),
      action: (
        <a href={LOGIN_DOCS} target="_blank" rel="noreferrer">
          {m.checklist_login_action()}
        </a>
      ),
    },
    {
      id: 'restore',
      done: lastRuns.fix?.result === 'ok' || lastRuns.fix?.result === 'warning',
      title: m.checklist_restore(),
      description: m.checklist_restore_desc(),
      action: (
        <Link to="/changes" search={{ tab: 'deleted' }}>
          {m.checklist_restore_action()}
        </Link>
      ),
    },
  ]
  const done = items.filter((item) => item.done).length
  if (done === items.length) return null

  const hide = () => {
    const next = [...hidden, configPath]
    setHidden(next)
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next))
    } catch {
      // Hidden until the next visit then
    }
  }

  return (
    <Card className="gap-0 py-0" data-testid="protection-checklist">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
        <h2 className="text-base font-semibold">
          {m.checklist_title()}{' '}
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            {m.checklist_progress({ done, total: items.length })}
          </span>
        </h2>
        <Button variant="ghost" size="sm" onClick={hide}>
          <X />
          {m.checklist_hide()}
        </Button>
      </div>
      <ul className="divide-y">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
          >
            {item.done ? (
              <Check className="size-5 shrink-0 text-green-600" />
            ) : (
              <Circle className="size-5 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0 flex-1 basis-60">
              <p
                className={cn(
                  'text-sm font-medium',
                  item.done && 'text-muted-foreground',
                )}
              >
                {item.title}
              </p>
              {!item.done && (
                <p className="text-sm text-muted-foreground">
                  {item.description}
                </p>
              )}
            </div>
            {!item.done && (
              <Button asChild variant="outline" size="sm">
                {item.action}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
