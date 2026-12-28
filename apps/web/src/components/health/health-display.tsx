import type { DiskIssue, SnapRaidStatus } from '@shared/types'
import {
  AlertTriangle,
  CircleHelp,
  HardDrive,
  Loader2,
  type LucideIcon,
  OctagonAlert,
  ShieldAlert,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import type { Health } from '../../lib/array-health'
import { cn } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'

export const HEALTH_STYLES: Record<
  Health,
  {
    tile: string
    ping: string
    value: string
    alert: 'warning' | 'destructive' | 'info' | 'default'
    icon: LucideIcon
  }
> = {
  healthy: {
    tile: 'bg-green-50 text-green-700',
    ping: 'bg-green-500',
    value: '',
    alert: 'default',
    icon: ShieldCheck,
  },
  watch: {
    tile: 'bg-yellow-50 text-yellow-800',
    ping: 'bg-yellow-500',
    value: 'text-yellow-800',
    alert: 'warning',
    icon: HardDrive,
  },
  scrub_failed: {
    tile: 'bg-orange-50 text-orange-700',
    ping: 'bg-orange-500',
    value: 'text-orange-700',
    alert: 'warning',
    icon: AlertTriangle,
  },
  attention: {
    tile: 'bg-yellow-50 text-yellow-800',
    ping: 'bg-yellow-500',
    value: 'text-yellow-800',
    alert: 'warning',
    icon: AlertTriangle,
  },
  sync_incomplete: {
    tile: 'bg-orange-50 text-orange-700',
    ping: 'bg-orange-500',
    value: 'text-orange-700',
    alert: 'warning',
    icon: AlertTriangle,
  },
  disk_changed: {
    tile: 'bg-yellow-50 text-yellow-800',
    ping: 'bg-yellow-500',
    value: 'text-yellow-800',
    alert: 'warning',
    icon: AlertTriangle,
  },
  errors: {
    tile: 'bg-red-50 text-red-700',
    ping: 'bg-red-500',
    value: 'text-red-700',
    alert: 'destructive',
    icon: ShieldAlert,
  },
  failing: {
    tile: 'bg-red-50 text-red-700',
    ping: 'bg-red-500',
    value: 'text-red-700',
    alert: 'destructive',
    icon: OctagonAlert,
  },
  fs_degraded: {
    tile: 'bg-red-50 text-red-700',
    ping: 'bg-red-500',
    value: 'text-red-700',
    alert: 'destructive',
    icon: HardDrive,
  },
  degraded: {
    tile: 'bg-red-50 text-red-700',
    ping: 'bg-red-500',
    value: 'text-red-700',
    alert: 'destructive',
    icon: Unplug,
  },
  busy: {
    tile: 'bg-blue-50 text-blue-700',
    ping: 'bg-blue-500',
    value: 'text-blue-700',
    alert: 'info',
    icon: Loader2,
  },
  unknown: {
    tile: 'bg-muted text-muted-foreground',
    ping: 'bg-gray-400',
    value: 'text-muted-foreground',
    alert: 'default',
    icon: CircleHelp,
  },
}

// Tinted icon; a calm ring pulses while all is well, errors pulse to draw the eye
export const HealthBadge = ({ health }: { health: Health }) => {
  const { tile, ping, icon: Icon } = HEALTH_STYLES[health]
  const pulses =
    health === 'healthy' ||
    health === 'errors' ||
    health === 'failing' ||
    health === 'fs_degraded' ||
    health === 'degraded'
  return (
    <span className="relative flex size-8 shrink-0 items-center justify-center">
      {pulses && (
        <span className={`ui-ping absolute inset-0 rounded-lg ${ping}`} />
      )}
      <span
        className={`relative flex size-8 items-center justify-center rounded-lg ${tile}`}
      >
        <Icon className={cn('size-4', health === 'busy' && 'animate-spin')} />
      </span>
    </span>
  )
}

export const getHealthTitle = (
  health: Health,
  syncOverdue: boolean,
  scrubOverdue: boolean,
): string => {
  switch (health) {
    case 'healthy':
      return m.health_healthy()
    case 'watch':
      return m.health_watch()
    case 'scrub_failed':
      return m.health_scrub_failed()
    case 'attention':
      return syncOverdue && scrubOverdue
        ? m.health_attention_both()
        : syncOverdue
          ? m.health_attention_sync()
          : m.health_attention_scrub()
    case 'sync_incomplete':
      return m.health_sync_incomplete()
    case 'disk_changed':
      return m.health_disk_changed()
    case 'errors':
      return m.health_errors()
    case 'failing':
      return m.health_failing()
    case 'fs_degraded':
      return m.health_fs_degraded()
    case 'degraded':
      return m.health_degraded()
    case 'busy':
      return m.health_busy()
    case 'unknown':
      return m.health_unknown()
  }
}

export const getHealthMessage = (
  health: Health,
  status: SnapRaidStatus | undefined,
  smartCritical: string[],
  smartWatch: string[],
  fsDegraded: string[],
): string => {
  switch (health) {
    case 'healthy':
      return m.health_healthy_msg()
    case 'watch':
      return m.health_watch_msg({ disks: smartWatch.join(', ') })
    case 'scrub_failed':
      return m.health_scrub_failed_msg()
    case 'attention':
      // The overdue runs below explain themselves
      return ''
    case 'sync_incomplete':
      // Unsynced blocks come from the content file, a failed run from its log
      return status?.unsyncedBlocks
        ? m.health_sync_incomplete_blocks({ count: status.unsyncedBlocks })
        : m.health_sync_incomplete_msg()
    case 'disk_changed':
      return m.health_disk_changed_msg()
    case 'errors':
      return status?.unconfiguredDisk
        ? m.health_unconfigured_disk({ disk: status.unconfiguredDisk })
        : m.health_errors_msg()
    case 'failing':
      return m.health_failing_msg({ disks: smartCritical.join(', ') })
    case 'fs_degraded':
      return m.health_fs_degraded_msg({ disks: fsDegraded.join(', ') })
    case 'degraded':
      return m.health_degraded_msg()
    case 'busy':
      return m.health_busy_msg()
    case 'unknown':
      return m.health_unknown_msg()
  }
}

export const describeDiskIssue = (issue: DiskIssue) => {
  const { disk, path } = issue
  switch (issue.kind) {
    case 'missing':
      return m.health_disk_missing({ disk, path })
    case 'empty':
      return m.health_disk_empty({
        disk,
        path,
        count: (issue.files ?? 0).toLocaleString(getLocale()),
      })
    case 'uuid_changed':
      return m.health_disk_uuid_changed({ disk, path })
  }
}
