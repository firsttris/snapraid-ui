import { CRITICAL_CELSIUS, type SmartAssessment } from '@shared/smart-health'
import type { DiskSelfTest, SmartDiskInfo } from '@shared/types'
import { Activity } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { Card } from '../ui/card'
import {
  DETAILS_ID,
  describeSmartReason,
  diskAnchor,
  driveType,
  formatPercent,
  formatYears,
  getFailureProbabilityColor,
  getWearColor,
  LEVEL_STYLES,
  StableCrcNote,
  StatusBadge,
  TEMPERATURE_BAR,
  TEMPERATURE_TEXT,
  temperatureLevel,
} from './smart-display'

const Stat = ({
  label,
  title,
  className,
  children,
}: {
  label: string
  title?: string
  className?: string
  children: ReactNode
}) => (
  <div className="min-w-0" title={title}>
    <div className="truncate text-xs text-muted-foreground">{label}</div>
    <div
      className={cn(
        'truncate text-lg font-semibold tabular-nums tracking-tight',
        className,
      )}
    >
      {children}
    </div>
  </div>
)

const Unit = ({ children }: { children: ReactNode }) => (
  <span className="ml-0.5 text-sm font-normal text-muted-foreground">
    {children}
  </span>
)

export const DiskCard = ({
  disk,
  assessment,
  threshold,
  selected,
  onSelect,
  selfTest,
}: {
  disk: SmartDiskInfo
  assessment: SmartAssessment
  threshold: number
  selected: boolean
  onSelect: () => void
  selfTest?: DiskSelfTest
}) => {
  const style = LEVEL_STYLES[assessment.level]
  const tempLevel =
    disk.temperature === undefined ? 'ok' : temperatureLevel(disk.temperature)
  const missing = <span className="text-muted-foreground">–</span>

  return (
    <Card
      id={diskAnchor(disk)}
      className={cn(
        'relative scroll-mt-4 gap-4 p-5 has-[[data-select]:focus-visible]:ring-[3px] has-[[data-select]:focus-visible]:ring-ring/50',
        style.card,
        selected && 'ring-2 ring-ring',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold">
            <span
              aria-hidden
              className={cn(
                'size-2 shrink-0 rounded-full',
                disk.standby ? 'bg-muted-foreground' : style.dot,
              )}
            />
            {/* Covers the whole card, a click anywhere picks the disk */}
            <button
              type="button"
              data-select
              onClick={onSelect}
              aria-pressed={selected}
              aria-controls={DETAILS_ID}
              className="truncate text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
            >
              {disk.name}
            </button>
          </h3>
          {(disk.model || disk.size) && (
            <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
              {[disk.model, disk.size].filter(Boolean).join(' · ')}
            </p>
          )}
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {[disk.device, disk.interface, driveType(disk)]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <StatusBadge disk={disk} level={assessment.level} />
      </div>

      {selfTest?.running && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400">
          <Activity className="size-3.5" />
          {selfTest.running.remainingPercent !== undefined
            ? m.selftest_card_running_percent({
                percent: selfTest.running.remainingPercent,
              })
            : m.selftest_running()}
        </p>
      )}

      {disk.standby ? (
        <p className="text-sm text-muted-foreground">
          {m.smart_monitor_standby_hint()}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat
              label={m.smart_monitor_temperature()}
              className={TEMPERATURE_TEXT[tempLevel]}
            >
              {disk.temperature === undefined ? (
                missing
              ) : (
                <>
                  {disk.temperature}
                  <Unit>°C</Unit>
                </>
              )}
            </Stat>
            <Stat
              label={m.smart_stat_failure()}
              title={`${m.smart_monitor_failure_probability()} ${m.smart_monitor_per_year()}`}
              className={
                disk.failureProbability === undefined
                  ? ''
                  : getFailureProbabilityColor(
                      disk.failureProbability,
                      threshold,
                    )
              }
            >
              {disk.failureProbability === undefined ? (
                missing
              ) : (
                <>
                  {formatPercent(disk.failureProbability, 2)}
                  <Unit>%</Unit>
                </>
              )}
            </Stat>
            <Stat
              label={m.smart_stat_power_on()}
              title={
                disk.powerOnHours === undefined
                  ? undefined
                  : `${disk.powerOnHours.toLocaleString(getLocale())} ${m.smart_monitor_hours()} (${formatYears(disk.powerOnHours)} ${m.smart_monitor_years()})`
              }
            >
              {disk.powerOnHours === undefined ? (
                missing
              ) : (
                <>
                  {formatYears(disk.powerOnHours)}
                  <Unit>{m.smart_unit_years_short()}</Unit>
                </>
              )}
            </Stat>
          </div>

          {/* Counters are only worth a line when they count something */}
          {(disk.wearLevel !== undefined ||
            !!disk.errorMedium ||
            !!disk.errorProtocol) && (
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {disk.wearLevel !== undefined && (
                <div className="flex gap-1">
                  <dt className="text-muted-foreground">
                    {m.smart_monitor_wear_level()}
                  </dt>
                  <dd
                    className={cn(
                      'font-medium tabular-nums',
                      getWearColor(disk.wearLevel),
                    )}
                  >
                    {disk.wearLevel} %
                  </dd>
                </div>
              )}
              {!!disk.errorMedium && (
                <div className="flex gap-1">
                  <dt className="text-muted-foreground">
                    {m.smart_monitor_media_errors()}
                  </dt>
                  <dd className="font-medium tabular-nums text-orange-700">
                    {disk.errorMedium.toLocaleString(getLocale())}
                  </dd>
                </div>
              )}
              {!!disk.errorProtocol && (
                <div className="flex gap-1">
                  <dt className="text-muted-foreground">
                    {m.smart_monitor_error_log()}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {disk.errorProtocol.toLocaleString(getLocale())}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {disk.temperature !== undefined && (
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              title={m.smart_temperature_bar({
                celsius: disk.temperature,
                critical: CRITICAL_CELSIUS,
              })}
            >
              <div
                className={cn(
                  'ui-bar ui-bar-glow h-full rounded-full',
                  TEMPERATURE_BAR[tempLevel],
                )}
                style={{
                  width: `${Math.min(100, Math.max(0, (disk.temperature / CRITICAL_CELSIUS) * 100))}%`,
                }}
              />
            </div>
          )}
        </>
      )}

      {assessment.reasons.length > 0 && (
        <ul className={cn('space-y-1 rounded-md p-2.5 text-xs', style.box)}>
          {assessment.reasons.map((reason) => (
            <li key={reason.kind + describeSmartReason(reason)}>
              {describeSmartReason(reason)}
            </li>
          ))}
        </ul>
      )}

      <StableCrcNote disk={disk} />
    </Card>
  )
}
