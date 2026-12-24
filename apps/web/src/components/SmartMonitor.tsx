import {
  assessSmart,
  DEFAULT_SMART_FAILURE_THRESHOLD,
  smartHints,
} from '@shared/smart-health'
import type { SmartDiskInfo } from '@shared/types'
import {
  AlertTriangle,
  ChevronRight,
  CircleCheck,
  OctagonAlert,
  Wrench,
} from 'lucide-react'
import { useState } from 'react'
import {
  useNotificationSettings,
  useSelfTests,
  useSmart,
  useSmartHistory,
} from '../hooks/queries'
import * as m from '../paraglide/messages'
import { DiskCard } from './smart/DiskCard'
import { DiskDetails } from './smart/DiskDetails'
import {
  DETAILS_ID,
  describeSmartReason,
  diskKey,
  formatPercent,
  HINT_TEXT,
  hasAttributeProblem,
} from './smart/smart-display'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Card } from './ui/card'

interface SmartMonitorProps {
  configPath: string
}

export const SmartMonitor = ({ configPath }: SmartMonitorProps) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const {
    data: report,
    isLoading: loading,
    error: queryError,
  } = useSmart(configPath || undefined)
  const error = queryError?.message
  const { data: history } = useSmartHistory(
    configPath || undefined,
    report?.timestamp,
  )
  const selfTests = useSelfTests(configPath || undefined)

  // Same threshold as the SMART notifications, so the page and the messages agree
  const { data: notificationSettings } = useNotificationSettings()
  const threshold =
    notificationSettings?.smartFailureThreshold ??
    DEFAULT_SMART_FAILURE_THRESHOLD

  const assessed = (report?.disks ?? []).map((disk) => ({
    disk,
    assessment: assessSmart(disk, threshold),
  }))
  const problems = assessed.filter(
    ({ assessment }) => assessment.level !== 'ok',
  )
  const critical = problems.filter(
    ({ assessment }) => assessment.level === 'critical',
  )
  const warnings = problems.filter(
    ({ assessment }) => assessment.level === 'warning',
  )

  // Until a disk is picked, show the one that needs attention, that is where the details are
  const selected =
    assessed.find(({ disk }) => diskKey(disk) === selectedKey) ??
    critical[0] ??
    warnings[0] ??
    assessed.find(({ disk }) => hasAttributeProblem(disk)) ??
    assessed.find(({ disk }) => (disk.attributes ?? []).length > 0) ??
    assessed[0]

  const showDetails = (disk: SmartDiskInfo) => {
    setSelectedKey(diskKey(disk))
    document
      .getElementById(DETAILS_ID)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      {loading && (
        <Alert>
          <AlertDescription>{m.smart_monitor_loading_hint()}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <OctagonAlert />
          <AlertTitle>{m.smart_monitor_error()}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {report && report.disks.length > 0 && problems.length === 0 && (
        <Alert variant="success">
          <CircleCheck />
          <AlertTitle>
            {m.smart_monitor_all_ok({ count: report.disks.length })}
          </AlertTitle>
          <AlertDescription>{m.smart_monitor_all_ok_hint()}</AlertDescription>
        </Alert>
      )}

      {[
        {
          group: critical,
          variant: 'destructive' as const,
          icon: <OctagonAlert />,
          title: m.smart_monitor_critical_message(),
        },
        {
          group: warnings,
          variant: 'warning' as const,
          icon: <AlertTriangle />,
          title: m.smart_monitor_warning_message(),
        },
      ]
        .filter(({ group }) => group.length > 0)
        .map(({ group, variant, icon, title }) => (
          <Alert key={variant} variant={variant}>
            {icon}
            <AlertTitle className="font-semibold">{title}</AlertTitle>
            <AlertDescription className="text-current">
              <ul className="space-y-1">
                {group.map(({ disk, assessment }) => (
                  <li key={diskKey(disk)}>
                    <a
                      href={`#${DETAILS_ID}`}
                      onClick={(event) => {
                        event.preventDefault()
                        showDetails(disk)
                      }}
                      className="font-semibold underline underline-offset-2 hover:no-underline"
                    >
                      {disk.name}
                    </a>
                    {' · '}
                    {assessment.reasons.map(describeSmartReason).join(', ')}
                  </li>
                ))}
              </ul>
              {smartHints(group.map(({ assessment }) => assessment)).map(
                (hint) => (
                  <p key={hint} className="flex items-start gap-1.5">
                    <Wrench className="mt-1 size-3.5 shrink-0 opacity-70" />
                    {HINT_TEXT[hint]()}
                  </p>
                ),
              )}
            </AlertDescription>
          </Alert>
        ))}

      {report?.arrayFailureProbability !== undefined && (
        <Card className="flex-row items-center gap-4 px-5 py-4">
          {/* Grows with the number of disks, the per-disk threshold does not apply */}
          <div className="shrink-0 whitespace-nowrap text-2xl font-semibold tabular-nums tracking-tight">
            {formatPercent(report.arrayFailureProbability, 0)} %
          </div>
          <div className="min-w-0 text-sm">
            <p className="font-medium">{m.smart_monitor_array_failure()}</p>
            <p className="text-muted-foreground">
              {m.smart_monitor_array_failure_hint()}
            </p>
          </div>
        </Card>
      )}

      {report && report.disks.length > 0 ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
            {assessed.map(({ disk, assessment }) => (
              <DiskCard
                key={diskKey(disk)}
                disk={disk}
                assessment={assessment}
                threshold={threshold}
                selected={selected?.disk === disk}
                onSelect={() => setSelectedKey(diskKey(disk))}
                selfTest={selfTests.data?.find(
                  (test) => test.disk === disk.name,
                )}
              />
            ))}
          </div>

          {selected && (
            <DiskDetails
              disk={selected.disk}
              history={history?.[selected.disk.name]}
              configPath={configPath}
              selfTests={selfTests}
            />
          )}

          {/* One report for the whole array, like snapraid status on the Integrity page */}
          {report.rawOutput.trim() && (
            <details className="group rounded-lg border bg-card">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                {m.smart_raw_output()}
              </summary>
              <pre className="max-h-[32rem] overflow-auto border-t bg-muted/50 p-4 font-mono text-xs">
                {report.rawOutput}
              </pre>
            </details>
          )}
        </>
      ) : (
        !loading &&
        !error && (
          <Card className="items-center px-6 py-10 text-center text-sm text-muted-foreground shadow-none">
            {m.smart_monitor_no_disks()}
          </Card>
        )
      )}
    </>
  )
}
