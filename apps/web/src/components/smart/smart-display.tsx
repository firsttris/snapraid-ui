import {
  attributeLevel,
  CRC_ATTRIBUTE_ID,
  CRITICAL_CELSIUS,
  CRITICAL_FAILURE_PROBABILITY,
  CRITICAL_WEAR_PERCENT,
  type ErrorAttribute,
  HOT_CELSIUS,
  type SmartHint,
  type SmartLevel,
  type SmartReason,
  WORN_PERCENT,
} from '@shared/smart-health'
import type { SmartDiskInfo } from '@shared/types'
import { Moon } from 'lucide-react'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { Badge } from '../ui/badge'

type BadgeVariant = 'success' | 'warning' | 'destructive' | 'secondary'

const STATUS_VARIANT: Record<SmartDiskInfo['status'], BadgeVariant> = {
  OK: 'success',
  FAIL: 'destructive',
  PREFAIL: 'destructive',
  LOGFAIL: 'warning',
  LOGERR: 'warning',
  SELFERR: 'warning',
  UNKNOWN: 'secondary',
}

export const LEVEL_STYLES: Record<
  SmartLevel,
  { card: string; dot: string; text: string; box: string }
> = {
  ok: { card: '', dot: 'bg-green-500', text: '', box: '' },
  warning: {
    card: 'border-yellow-500/50',
    dot: 'bg-yellow-500',
    text: 'text-yellow-700',
    box: 'bg-yellow-50 text-yellow-800',
  },
  critical: {
    card: 'border-red-500/60',
    dot: 'bg-red-500',
    text: 'text-red-700',
    box: 'bg-red-50 text-red-800',
  },
}

export const LEVEL_LABEL: Record<Exclude<SmartLevel, 'ok'>, () => string> = {
  warning: m.smart_level_warning,
  critical: m.smart_level_critical,
}

const LEVEL_BADGE: Record<Exclude<SmartLevel, 'ok'>, BadgeVariant> = {
  warning: 'warning',
  critical: 'destructive',
}

// Raw SMART status while all is fine, the verdict once something stands out
export const StatusBadge = ({
  disk,
  level,
}: {
  disk: SmartDiskInfo
  level: SmartLevel
}) =>
  disk.standby ? (
    <Badge variant="secondary">
      <Moon />
      {m.smart_monitor_standby()}
    </Badge>
  ) : level === 'ok' ? (
    <Badge variant={STATUS_VARIANT[disk.status]}>{disk.status}</Badge>
  ) : (
    <Badge variant={LEVEL_BADGE[level]}>{LEVEL_LABEL[level]()}</Badge>
  )

const ERROR_TEXT: Record<
  ErrorAttribute,
  (inputs: { count: number }) => string
> = {
  reported_uncorrectable: m.smart_reason_reported_uncorrectable,
  crc: m.smart_reason_crc,
  medium: m.smart_reason_medium_errors,
}

export const describeSmartReason = (reason: SmartReason): string => {
  switch (reason.kind) {
    case 'status':
      switch (reason.status) {
        case 'FAIL':
          return m.smart_reason_status_fail()
        case 'PREFAIL':
          return m.smart_reason_status_prefail()
        case 'LOGFAIL':
          return m.smart_reason_status_logfail()
        case 'LOGERR':
          return m.smart_reason_status_logerr()
        case 'SELFERR':
          return m.smart_reason_status_selferr()
        default:
          return reason.status
      }
    case 'unreadable':
      return m.smart_reason_unreadable()
    case 'errors':
      return ERROR_TEXT[reason.attribute]({ count: reason.count })
    case 'wear':
      return m.smart_reason_wear({ percent: reason.percent })
    case 'failure_probability':
      return m.smart_reason_probability({
        percent: formatPercent(reason.percent, 1),
      })
    case 'temperature':
      return m.smart_reason_temperature({ celsius: reason.celsius })
    case 'sectors':
      switch (reason.attribute) {
        case 'reallocated':
          return m.smart_reason_reallocated({ count: reason.count })
        case 'pending':
          return m.smart_reason_pending({ count: reason.count })
        case 'uncorrectable':
          return m.smart_reason_uncorrectable({ count: reason.count })
      }
  }
}

export const HINT_TEXT: Record<SmartHint, () => string> = {
  replace: m.smart_hint_replace,
  cable: m.smart_hint_cable,
  cooling: m.smart_hint_cooling,
  access: m.smart_hint_access,
}

// SnapRAID rates healthy disks at a few percent per year, only the threshold is worth a color
export const getFailureProbabilityColor = (
  probability: number,
  threshold: number,
) =>
  probability >= CRITICAL_FAILURE_PROBABILITY
    ? 'text-red-700'
    : probability >= threshold
      ? 'text-orange-700'
      : ''

export const formatPercent = (value: number, digits: number) =>
  value.toLocaleString(getLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })

// Same limits as assessSmart, warm is still fine
export const temperatureLevel = (celsius: number): SmartLevel =>
  celsius >= CRITICAL_CELSIUS
    ? 'critical'
    : celsius > HOT_CELSIUS
      ? 'warning'
      : 'ok'

export const TEMPERATURE_TEXT: Record<SmartLevel, string> = {
  ok: '',
  warning: 'text-orange-700',
  critical: 'text-red-700',
}

export const TEMPERATURE_BAR: Record<SmartLevel, string> = {
  ok: 'bg-green-500',
  warning: 'bg-orange-500',
  critical: 'bg-red-500',
}

export const getWearColor = (percent: number) =>
  percent >= CRITICAL_WEAR_PERCENT
    ? 'text-red-700'
    : percent >= WORN_PERCENT
      ? 'text-orange-700'
      : ''

export const ATTRIBUTE_ROW_STYLES: Record<SmartLevel, string> = {
  ok: '',
  warning: 'bg-yellow-50 text-yellow-800 hover:bg-yellow-50',
  critical: 'bg-red-50 text-red-800 font-semibold hover:bg-red-50',
}

export const formatYears = (hours: number) =>
  (hours / 24 / 365).toLocaleString(getLocale(), { maximumFractionDigits: 1 })

export const driveType = (disk: SmartDiskInfo) =>
  disk.rotationRate === undefined
    ? undefined
    : disk.rotationRate === 0
      ? m.smart_monitor_ssd()
      : m.smart_monitor_hdd({ rpm: disk.rotationRate })

// Disks outside the array have no name, the device tells them apart
export const diskKey = (disk: SmartDiskInfo) => `${disk.device}:${disk.name}`

export const diskAnchor = (disk: SmartDiskInfo) =>
  `smart-disk-${diskKey(disk).replace(/[^\w-]/g, '_')}`

export const DETAILS_ID = 'smart-details'

export const hasAttributeProblem = (disk: SmartDiskInfo) =>
  (disk.attributes ?? []).some((attr) => attributeLevel(attr, disk) !== 'ok')

// Transfer errors that stopped growing, a past cable problem worth a mention but no warning
export const StableCrcNote = ({ disk }: { disk: SmartDiskInfo }) => {
  const raw = disk.attributes?.find((attr) => attr.id === CRC_ATTRIBUTE_ID)?.raw
  if (!disk.crcStableSince || !raw) return null
  return (
    <p className="text-xs text-muted-foreground">
      {m.smart_crc_stable({
        count: Number.parseInt(raw, 10).toLocaleString(getLocale()),
        date: new Date(disk.crcStableSince).toLocaleDateString(getLocale()),
      })}
    </p>
  )
}
