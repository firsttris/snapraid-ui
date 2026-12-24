import type { LastRun, SnapRaidStatus } from '@shared/types'
import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { oldestBlockStale } from '../../lib/array-health'
import { getResultLabel } from '../../lib/run-result'
import { cn, daysSince, formatRelativeTime } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { LogLink } from '../ArrayHealthPanel'
import { Skeleton } from '../Skeleton'
import { Badge } from '../ui/badge'
import { Card } from '../ui/card'

// Shape of a tile's value and its caption
export const TileSkeleton = () => (
  <>
    <Skeleton className="h-7 w-28" />
    <Skeleton className="h-4 w-20" />
  </>
)

export const Tile = ({
  label,
  corner,
  children,
}: {
  label: string
  corner?: ReactNode // Badge or icon at the top right
  children: ReactNode
}) => (
  <Card className="min-w-0 gap-2 p-[18px]">
    <div className="flex min-h-6 items-center justify-between gap-2">
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      {corner}
    </div>
    {children}
  </Card>
)

export const TileValue = ({
  className,
  title,
  children,
}: {
  className?: string
  title?: string
  children: ReactNode
}) => (
  <p
    className={cn('text-[22px] font-semibold tracking-tight', className)}
    title={title}
  >
    {children}
  </p>
)

export const TileCaption = ({ children }: { children: ReactNode }) => (
  <div className="text-[13px] text-muted-foreground">{children}</div>
)

const RESULT_BADGE: Record<
  LastRun['result'],
  'success' | 'warning' | 'destructive' | 'secondary'
> = {
  ok: 'success',
  warning: 'warning',
  error: 'destructive',
  aborted: 'secondary',
  incomplete: 'secondary',
}

export const LastRunTile = ({
  label,
  icon: Icon,
  run,
  staleDays,
  running,
  missingLabel,
  checkedAt,
  children,
}: {
  label: string
  icon: LucideIcon
  run: LastRun | null | undefined
  staleDays: number
  // A later diff found nothing to sync: not overdue, and said so
  checkedAt?: string | null
  running: boolean
  missingLabel: string // No log found, "never" or just cleaned up logs
  children?: ReactNode
}) => {
  const idleIcon = <Icon className="size-4 text-muted-foreground" />
  if (running) {
    return (
      <Tile label={label} corner={idleIcon}>
        <TileValue className="flex items-center gap-2 text-blue-700">
          <span className="ui-ping size-2 rounded-full bg-blue-600" />
          {m.health_running_now()}
        </TileValue>
        {run && (
          <TileCaption>
            {m.health_previous_run({
              time: formatRelativeTime(run.timestamp, getLocale()),
              result: getResultLabel(run.result),
            })}
          </TileCaption>
        )}
        {children}
      </Tile>
    )
  }
  if (run === undefined) {
    return (
      <Tile label={label} corner={idleIcon}>
        <TileSkeleton />
      </Tile>
    )
  }
  if (run === null) {
    return (
      <Tile label={label} corner={idleIcon}>
        <TileValue className="text-muted-foreground">{missingLabel}</TileValue>
        {children}
      </Tile>
    )
  }

  const checked =
    checkedAt && Date.parse(checkedAt) > Date.parse(run.timestamp)
      ? checkedAt
      : undefined
  const isStale = daysSince(checked ?? run.timestamp) > staleDays
  return (
    <Tile
      label={label}
      corner={
        <Badge variant={RESULT_BADGE[run.result]}>
          {getResultLabel(run.result)}
        </Badge>
      }
    >
      <TileValue
        className={isStale ? 'text-orange-700' : undefined}
        title={new Date(run.timestamp).toLocaleString()}
      >
        {formatRelativeTime(run.timestamp, getLocale())}
      </TileValue>
      <div className="flex flex-wrap items-center gap-1">
        {isStale && <Badge variant="warning">{m.health_stale()}</Badge>}
        {run.logFile && <LogLink logFile={run.logFile} />}
      </div>
      {checked && (
        <TileCaption>
          {m.health_nothing_to_sync({
            time: formatRelativeTime(checked, getLocale()),
          })}
        </TileCaption>
      )}
      {children}
    </Tile>
  )
}

// Scrub coverage from the status: how much of the array was ever verified, and how long ago the oldest block
export const ScrubCoverage = ({
  status,
  keepingUp,
  hasScrubSchedule,
}: {
  status: SnapRaidStatus | undefined
  keepingUp: boolean
  hasScrubSchedule: boolean
}) => {
  if (status?.scrubPercentage === undefined) return null
  const oldestStale = oldestBlockStale(status) !== undefined
  // Old blocks while scrubs run are a backlog being worked off, not a problem
  const backlog = oldestStale && keepingUp
  return (
    <div className="space-y-1.5">
      <div
        className="h-1.5 rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={status.scrubPercentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={m.health_scrubbed_share({
          percent: status.scrubPercentage,
        })}
      >
        <div
          className="ui-bar ui-bar-glow h-full rounded-full bg-green-500"
          style={{ width: `${status.scrubPercentage}%` }}
        />
      </div>
      <TileCaption>
        {m.health_scrubbed_share({ percent: status.scrubPercentage })}
        {status.oldestScrubDays !== undefined && (
          <>
            {' · '}
            <span
              className={
                oldestStale && !backlog ? 'font-medium text-orange-700' : ''
              }
            >
              {m.health_oldest_block({ days: status.oldestScrubDays })}
            </span>
          </>
        )}
      </TileCaption>
      {backlog && (
        <TileCaption>
          {m.health_scrub_backlog()}
          {!hasScrubSchedule && (
            <>
              {' '}
              <Link
                to="/schedules"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {m.health_setup_schedule()} →
              </Link>
            </>
          )}
        </TileCaption>
      )}
    </div>
  )
}
