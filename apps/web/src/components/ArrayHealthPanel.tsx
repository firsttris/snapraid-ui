import type {
  JobProgress,
  LastRun,
  Schedule,
  SnapRaidCommand,
  SnapRaidStatus,
} from '@shared/types'
import { Link } from '@tanstack/react-router'
import {
  CalendarClock,
  FileText,
  Hourglass,
  Info,
  RefreshCw,
  ScanSearch,
} from 'lucide-react'
import { getArrayHealth } from '../lib/array-health'
import { getCommandLabel } from '../lib/commands'
import {
  formatRelativeTime,
  SCRUB_STALE_DAYS,
  SYNC_STALE_DAYS,
} from '../lib/utils'
import * as m from '../paraglide/messages'
import { getLocale } from '../paraglide/runtime'
import {
  LastRunTile,
  ScrubCoverage,
  Tile,
  TileCaption,
  TileSkeleton,
  TileValue,
} from './health/HealthTiles'
import {
  describeDiskIssue,
  getHealthMessage,
  getHealthTitle,
  HEALTH_STYLES,
  HealthBadge,
} from './health/health-display'
import { RunningJobBox } from './RunningJobBox'
import { LoadingHint, Skeleton } from './Skeleton'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Button } from './ui/button'

interface RunningJobInfo {
  command: string
  progress: JobProgress | null
  isAborting: boolean
}

interface ArrayHealthPanelProps {
  status: SnapRaidStatus | undefined
  isStatusLoading: boolean
  isStatusError: boolean
  isBusy: boolean
  statusTimestamp: string | undefined
  lastSync: LastRun | null | undefined
  lastScrub: LastRun | null | undefined
  nothingToSync?: string | null // A diff after the last sync found nothing to sync
  nextSchedule: Schedule | undefined
  hasScrubSchedule: boolean // An enabled schedule scrubs this config, also as part of a sync
  isSchedulesLoading: boolean
  runningJob: RunningJobInfo | undefined // Job of this config that is running right now
  smartCritical: string[] // Disks SMART rates critical, empty until SMART was read
  smartWatch: string[] // Disks SMART found something on, not critical yet
  fsDegraded: string[] // Disks on a filesystem running degraded with a missing device
  onExecute: (command: SnapRaidCommand) => void
  onAbort: () => void
  onFixErrors: () => void
  onScrubBad: () => void
  onTouch: () => void
  actionsDisabled: boolean
}

export const LogLink = ({ logFile }: { logFile: string }) => (
  <Link
    to="/logs"
    search={{ file: logFile }}
    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    title={logFile}
  >
    <FileText size={12} />
    {m.health_view_log()}
  </Link>
)

interface Hint {
  key: string
  text: string
  actionLabel: string
  onAction: () => void
}

const HintRow = ({ hint, disabled }: { hint: Hint; disabled: boolean }) => (
  <Alert variant="info">
    <Info />
    <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-inherit">
      <span className="min-w-0 flex-1">{hint.text}</span>
      <Button
        onClick={hint.onAction}
        disabled={disabled}
        variant="outline"
        size="sm"
      >
        {hint.actionLabel}
      </Button>
    </AlertDescription>
  </Alert>
)

export const ArrayHealthPanel = ({
  status,
  isStatusLoading,
  isStatusError,
  isBusy,
  statusTimestamp,
  lastSync,
  lastScrub,
  nothingToSync,
  nextSchedule,
  hasScrubSchedule,
  isSchedulesLoading,
  runningJob,
  onExecute,
  onAbort,
  onFixErrors,
  onScrubBad,
  onTouch,
  actionsDisabled,
  smartCritical,
  smartWatch,
  fsDegraded,
}: ArrayHealthPanelProps) => {
  const {
    health,
    diskIssues,
    lastSyncFailed,
    syncOverdue,
    scrubOverdue,
    oldestOverdue,
    keepingUp,
  } = getArrayHealth({
    status,
    isStatusError,
    isBusy,
    lastSync,
    lastScrub,
    nothingToSync,
    smartCritical,
    smartWatch,
    fsDegraded,
  })
  const badBlocks = health === 'errors' ? (status?.badBlocks ?? 0) : 0

  const unconfiguredDisk =
    health === 'errors' ? status?.unconfiguredDisk : undefined

  // Overdue runs are the reason for 'attention', so they go into its notice
  const overdue: Hint[] = []
  if (health === 'attention' && syncOverdue !== undefined) {
    overdue.push({
      key: 'sync',
      text: m.health_hint_sync_stale({ days: syncOverdue }),
      actionLabel: m.health_start_sync(),
      onAction: () => onExecute('sync'),
    })
  }
  if (
    health === 'attention' &&
    (scrubOverdue !== undefined || oldestOverdue !== undefined)
  ) {
    overdue.push({
      key: 'scrub',
      text:
        scrubOverdue !== undefined
          ? m.health_hint_scrub_stale({ days: scrubOverdue })
          : m.health_hint_scrub_oldest({ days: oldestOverdue ?? 0 }),
      actionLabel: m.health_start_scrub(),
      onAction: () => onExecute('scrub'),
    })
  }
  const hints: Hint[] = []
  if ((status?.zeroSubsecondFiles ?? 0) > 0) {
    hints.push({
      key: 'touch',
      text: m.health_zero_subsecond({ count: status?.zeroSubsecondFiles ?? 0 }),
      actionLabel: m.health_run_touch(),
      onAction: onTouch,
    })
  }

  const isLoading = isStatusLoading && !status
  const message = getHealthMessage(
    health,
    status,
    smartCritical,
    smartWatch,
    fsDegraded,
  )
  // Problems with something to do get a notice below the job, the tile keeps the headline
  const hasNotice =
    !runningJob &&
    !isLoading &&
    (overdue.length > 0 ||
      health === 'sync_incomplete' ||
      health === 'degraded' ||
      health === 'disk_changed' ||
      health === 'failing' ||
      health === 'fs_degraded' ||
      health === 'scrub_failed' ||
      health === 'watch' ||
      !!unconfiguredDisk ||
      badBlocks > 0)
  const HealthIcon = HEALTH_STYLES[health].icon

  return (
    <>
      {runningJob && (
        <RunningJobBox
          command={runningJob.command}
          progress={runningJob.progress}
          isAborting={runningJob.isAborting}
          onAbort={onAbort}
        />
      )}

      {hasNotice && (
        <Alert
          key={health}
          variant={HEALTH_STYLES[health].alert}
          className="ui-fade-in"
          aria-live="polite"
        >
          <HealthIcon />
          <AlertTitle className="font-semibold">
            {getHealthTitle(
              health,
              overdue.some((hint) => hint.key === 'sync'),
              overdue.some((hint) => hint.key === 'scrub'),
            )}
          </AlertTitle>
          <AlertDescription className="text-inherit">
            {(health === 'degraded' || health === 'disk_changed') && (
              <ul className="space-y-0.5 font-medium">
                {diskIssues.map((issue) => (
                  <li key={`${issue.type}:${issue.disk}`}>
                    {describeDiskIssue(issue)}
                  </li>
                ))}
              </ul>
            )}
            {message && <p>{message}</p>}
            {health === 'scrub_failed' && lastScrub?.logFile && (
              <LogLink logFile={lastScrub.logFile} />
            )}
            {(health === 'failing' || health === 'watch') && (
              <Link
                to="/smart"
                className="mt-1 inline-block font-medium underline-offset-4 hover:underline"
              >
                {m.health_smart_details()} →
              </Link>
            )}
            {unconfiguredDisk && (
              <Link
                to="/array"
                className="mt-1 inline-block font-medium underline-offset-4 hover:underline"
              >
                {m.health_open_config()} →
              </Link>
            )}
            {overdue.map((hint) => (
              <p key={hint.key}>{hint.text}</p>
            ))}
            {overdue.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {overdue.map((hint) => (
                  <Button
                    key={hint.key}
                    onClick={hint.onAction}
                    disabled={actionsDisabled}
                    variant="outline"
                    size="sm"
                  >
                    {hint.actionLabel}
                  </Button>
                ))}
                {/* A single scrub covers a few percent, regular ones keep the array verified */}
                {overdue.some((hint) => hint.key === 'scrub') &&
                  !hasScrubSchedule &&
                  !isSchedulesLoading && (
                    <Link
                      to="/schedules"
                      className="px-1 text-sm font-medium underline-offset-4 hover:underline"
                    >
                      {m.health_setup_schedule()} →
                    </Link>
                  )}
              </div>
            )}
            {health === 'sync_incomplete' && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  onClick={() => onExecute('sync')}
                  disabled={actionsDisabled}
                  variant="warning"
                  size="sm"
                >
                  {m.health_restart_sync()}
                </Button>
                {lastSyncFailed && lastSync?.logFile && (
                  <LogLink logFile={lastSync.logFile} />
                )}
              </div>
            )}
            {badBlocks > 0 && (
              <div className="mt-1">
                <p className="font-medium">
                  {m.health_bad_blocks({ count: badBlocks })}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    onClick={onFixErrors}
                    disabled={actionsDisabled}
                    variant="destructive"
                    size="sm"
                    title={m.health_heal_hint()}
                  >
                    {m.health_fix_errors()}
                  </Button>
                  <Button
                    onClick={onScrubBad}
                    disabled={actionsDisabled}
                    variant="destructiveOutline"
                    size="sm"
                  >
                    {m.health_scrub_bad()}
                  </Button>
                </div>
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}

      {!runningJob &&
        hints.map((hint) => (
          <HintRow key={hint.key} hint={hint} disabled={actionsDisabled} />
        ))}

      {/* Two by two on tablets and next to a sidebar, in one row once there is room */}
      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @4xl:grid-cols-4">
          <Tile
            label={m.health_title()}
            corner={!isLoading && <HealthBadge health={health} />}
          >
            {isLoading ? (
              <>
                <Skeleton className="h-7 w-28" />
                <LoadingHint>{m.health_loading()}</LoadingHint>
              </>
            ) : (
              <div key={health} role="status" className="ui-fade-in space-y-2">
                <TileValue className={HEALTH_STYLES[health].value}>
                  {getHealthTitle(
                    health,
                    overdue.some((hint) => hint.key === 'sync'),
                    overdue.some((hint) => hint.key === 'scrub'),
                  )}
                </TileValue>
                {!hasNotice && message && <TileCaption>{message}</TileCaption>}
                {status && (
                  <Link
                    to="/integrity"
                    className="block text-[13px] font-medium underline-offset-4 hover:underline"
                  >
                    {m.health_details()} →
                  </Link>
                )}
                {isBusy && status && statusTimestamp && (
                  <TileCaption>
                    <span className="flex items-center gap-1">
                      <Hourglass className="size-3 shrink-0" />
                      {m.health_busy_stale({
                        time: formatRelativeTime(statusTimestamp, getLocale()),
                      })}
                    </span>
                  </TileCaption>
                )}
              </div>
            )}
          </Tile>
          <LastRunTile
            label={m.health_last_sync()}
            icon={RefreshCw}
            run={lastSync}
            staleDays={SYNC_STALE_DAYS}
            checkedAt={nothingToSync}
            running={runningJob?.command === 'sync'}
            // A readable status needs a content file, so a sync ran before
            missingLabel={status ? m.health_no_log() : m.health_never()}
          />
          <LastRunTile
            label={m.health_last_scrub()}
            icon={ScanSearch}
            run={lastScrub}
            staleDays={SCRUB_STALE_DAYS}
            running={runningJob?.command === 'scrub'}
            missingLabel={
              status?.scrubPercentage ? m.health_no_log() : m.health_never()
            }
          >
            <ScrubCoverage
              status={status}
              keepingUp={keepingUp}
              hasScrubSchedule={hasScrubSchedule || isSchedulesLoading}
            />
          </LastRunTile>
          <Tile
            label={m.health_next_job()}
            corner={<CalendarClock className="size-4 text-muted-foreground" />}
          >
            {isSchedulesLoading ? (
              <TileSkeleton />
            ) : nextSchedule?.nextRun ? (
              <>
                <TileValue
                  title={new Date(nextSchedule.nextRun).toLocaleString()}
                >
                  {formatRelativeTime(nextSchedule.nextRun, getLocale())}
                </TileValue>
                <TileCaption>
                  <p className="truncate">
                    {nextSchedule.name} ({getCommandLabel(nextSchedule.command)}
                    )
                  </p>
                </TileCaption>
              </>
            ) : (
              <>
                <TileValue className="text-muted-foreground">
                  {m.health_no_schedule()}
                </TileValue>
                <Link
                  to="/schedules"
                  className="text-[13px] font-medium underline-offset-4 hover:underline"
                >
                  {m.health_setup_schedule()} →
                </Link>
              </>
            )}
          </Tile>
        </div>
      </div>
    </>
  )
}
