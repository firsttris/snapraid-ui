import type { DiskIssue, LastRun, SnapRaidStatus } from '@shared/types'
import {
  daysSince,
  SCRUB_OLDEST_STALE_DAYS,
  SCRUB_STALE_DAYS,
  SYNC_STALE_DAYS,
  scrubKeepingUp,
} from './utils'

export type Health =
  | 'healthy'
  | 'watch'
  | 'scrub_failed'
  | 'attention'
  | 'sync_incomplete'
  | 'disk_changed'
  | 'errors'
  | 'failing'
  | 'fs_degraded'
  | 'degraded'
  | 'busy'
  | 'unknown'

// Overdue runs; the tiles flag them too, the hints add the action
export const staleDays = (run: LastRun | null | undefined, limit: number) => {
  if (!run) return undefined
  const days = daysSince(run.timestamp)
  // Rounded like the tile's "9 days ago", so notice and tile say the same
  return days > limit ? Math.round(days) : undefined
}

/** The last sync, or a later diff that found nothing to sync */
export const protectedAsOf = (
  lastSync: LastRun | null | undefined,
  nothingToSync: string | null | undefined,
): LastRun | null | undefined =>
  lastSync &&
  nothingToSync &&
  Date.parse(nothingToSync) > Date.parse(lastSync.timestamp)
    ? { ...lastSync, timestamp: nothingToSync }
    : lastSync

// Recent partial scrubs can leave old blocks behind, the status knows their age
export const oldestBlockStale = (status: SnapRaidStatus | undefined) =>
  status?.oldestScrubDays !== undefined &&
  status.oldestScrubDays > SCRUB_OLDEST_STALE_DAYS
    ? status.oldestScrubDays
    : undefined

interface HealthInput {
  status: SnapRaidStatus | undefined
  isStatusError: boolean
  isBusy: boolean
  lastSync: LastRun | null | undefined
  lastScrub: LastRun | null | undefined
  // A diff after the last sync found nothing to sync (LastRuns.nothingToSync)
  nothingToSync?: string | null
  smartCritical?: string[]
  smartWatch?: string[]
  fsDegraded?: string[]
}

// A missing or empty disk is not there, a changed filesystem is expected after replacing one
const isUnavailable = (issue: DiskIssue) => issue.kind !== 'uuid_changed'

/**
 * Overall state of the array from the status and the last runs, shared by the
 * panel and the page's command buttons
 */
export const getArrayHealth = ({
  status,
  isStatusError,
  isBusy,
  lastSync,
  lastScrub,
  nothingToSync,
  smartCritical = [],
  smartWatch = [],
  fsDegraded = [],
}: HealthInput) => {
  const diskIssues = status?.diskIssues ?? []
  // status only reads the content file, so it still looks healthy when the last
  // sync failed before recording new files
  const lastSyncFailed =
    !!lastSync && lastSync.result !== 'ok' && lastSync.result !== 'warning'
  // A sync with nothing to record protects nothing more: the array counts as protected as of
  // the diff that found nothing (#92)
  const syncOverdue = staleDays(
    protectedAsOf(lastSync, nothingToSync),
    SYNC_STALE_DAYS,
  )
  const scrubOverdue = staleDays(lastScrub, SCRUB_STALE_DAYS)
  const keepingUp = scrubKeepingUp(lastScrub)
  const oldestOverdue = keepingUp ? undefined : oldestBlockStale(status)
  // While a job holds SnapRAID's lock the last known status (kept across reloads) stands in
  const health: Health = !status
    ? isBusy
      ? 'busy'
      : 'unknown'
    : isStatusError && !isBusy
      ? 'unknown'
      : diskIssues.some(isUnavailable)
        ? 'degraded'
        : fsDegraded.length > 0
          ? 'fs_degraded'
          : smartCritical.length > 0
            ? 'failing'
            : status.hasErrors
              ? 'errors'
              : status.syncIncomplete || lastSyncFailed
                ? 'sync_incomplete'
                : diskIssues.length > 0
                  ? 'disk_changed'
                  : syncOverdue !== undefined ||
                      scrubOverdue !== undefined ||
                      oldestOverdue !== undefined
                    ? 'attention'
                    : // Files that changed meanwhile are only a warning, an aborted scrub was asked for
                      lastScrub?.result === 'error'
                      ? 'scrub_failed'
                      : smartWatch.length > 0
                        ? 'watch'
                        : 'healthy'
  // Sync is the fix for most problems, it only stands out when it is due
  const syncDue =
    health === 'sync_incomplete' ||
    (health === 'attention' && syncOverdue !== undefined)
  return {
    health,
    diskIssues,
    lastSyncFailed,
    syncOverdue,
    scrubOverdue,
    oldestOverdue,
    keepingUp,
    syncDue,
  }
}
