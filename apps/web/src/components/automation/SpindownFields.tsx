import type { MaintenanceSettings, SpindownDisk } from '@shared/types'
import { AlertCircle } from 'lucide-react'
import { useSpindownStatus } from '../../hooks/queries'
import { formatRelativeTime } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { Alert, AlertDescription } from '../ui/alert'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { fieldClass, hintClass } from './SectionCard'

export function SpindownFields({
  settings,
  active,
  onChange,
}: {
  settings: MaintenanceSettings['spindown']
  active: boolean // Saved as enabled, the monitor is watching
  onChange: (changes: Partial<MaintenanceSettings['spindown']>) => void
}) {
  const { data: status } = useSpindownStatus(active)

  return (
    <>
      <div className={fieldClass}>
        <Label htmlFor="spindown-idle">{m.automation_spindown_idle()}</Label>
        <div className="flex items-center gap-2">
          <Input
            id="spindown-idle"
            type="number"
            min={5}
            max={1440}
            value={settings.idleMinutes}
            onChange={(e) =>
              onChange({ idleMinutes: Number(e.target.value) || 0 })
            }
            className="w-24 bg-background"
          />
          <span className="text-sm text-muted-foreground">
            {m.automation_spindown_minutes()}
          </span>
        </div>
        <p className={hintClass}>{m.automation_spindown_hint()}</p>
      </div>

      <div className={fieldClass}>
        <span className="text-sm font-medium">
          {m.automation_spindown_disks()}
        </span>
        {!active ? (
          <p className={hintClass}>{m.automation_spindown_waiting()}</p>
        ) : status?.error ? (
          <Alert variant="warning">
            <AlertCircle />
            <AlertDescription className="text-inherit">
              {m.automation_spindown_error({ error: status.error })}
            </AlertDescription>
          </Alert>
        ) : status && status.disks.length === 0 ? (
          <p className={hintClass}>{m.automation_spindown_no_disks()}</p>
        ) : (
          <div className="divide-y rounded-lg border bg-background">
            {status?.disks.map((disk) => (
              <SpindownRow
                key={`${disk.configPath}|${disk.disk}`}
                disk={disk}
                idleMinutes={status.idleMinutes}
              />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function SpindownRow({
  disk,
  idleMinutes,
}: {
  disk: SpindownDisk
  idleMinutes: number
}) {
  const locale = getLocale()
  const sleepsAt = new Date(
    new Date(disk.lastActivity).getTime() + idleMinutes * 60_000,
  ).toISOString()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
      <span
        className={`size-2 shrink-0 rounded-full ${disk.spunDownAt ? 'border-2 border-gray-400' : 'ui-led bg-green-500'}`}
      />
      <span className="font-medium">{disk.disk}</span>
      <span className="font-mono text-xs text-muted-foreground">
        {disk.device}
      </span>
      <span className="ml-auto text-xs text-muted-foreground">
        {disk.spunDownAt
          ? m.automation_spindown_asleep({
              time: formatRelativeTime(disk.spunDownAt, locale),
            })
          : `${m.automation_spindown_active({
              time: formatRelativeTime(disk.lastActivity, locale),
            })} · ${m.automation_spindown_due({
              time: formatRelativeTime(sleepsAt, locale),
            })}`}
      </span>
    </div>
  )
}
