import type { DaemonCheck, DaemonTarget, DaemonWarning } from '@shared/types'
import { AlertCircle, Plug, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useConfig } from '../../hooks/queries'
import { engineApi } from '../../lib/api/engine'
import * as m from '../../paraglide/messages'
import { errorMessage } from '../Feedback'
import { Select } from '../Select'
import { Alert, AlertDescription } from '../ui/alert'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { fieldClass, hintClass } from './SectionCard'

const DAEMON_WARNING: Record<DaemonWarning, () => string> = {
  schedule: m.automation_daemon_warn_schedule,
  spindown: m.automation_daemon_warn_spindown,
  docker_pause: m.automation_daemon_warn_docker_pause,
  notifications: m.automation_daemon_warn_notifications,
  other_array: m.automation_daemon_warn_other_array,
}

// snapraid-daemon listens on 7627, further instances usually on the next ports
export const newTarget = (port: number): DaemonTarget => ({
  configPath: '',
  url: `http://127.0.0.1:${port}`,
  username: '',
  password: '',
})

// One daemon per array: each entry is a snapraidd instance (snapraidd@<name>) with its own port
export function DaemonList({
  daemons,
  onChange,
}: {
  daemons: DaemonTarget[]
  onChange: (daemons: DaemonTarget[]) => void
}) {
  const { data: config } = useConfig()
  const configs = config?.snapraidConfigs ?? []
  const free = configs.filter(
    (entry) => !daemons.some((target) => target.configPath === entry.path),
  )

  const update = (index: number, changes: Partial<DaemonTarget>) =>
    onChange(
      daemons.map((target, i) =>
        i === index ? { ...target, ...changes } : target,
      ),
    )

  return (
    <>
      {daemons.map((target, index) => (
        <DaemonFields
          // Entries have no id; one is only ever added at the end or removed as a whole
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          key={index}
          index={index}
          target={target}
          configOptions={configs.filter(
            (entry) =>
              entry.path === target.configPath ||
              !daemons.some((other) => other.configPath === entry.path),
          )}
          onChange={(changes) => update(index, changes)}
          onRemove={
            daemons.length > 1
              ? () => onChange(daemons.filter((_, i) => i !== index))
              : undefined
          }
        />
      ))}
      {free.length > 0 && daemons.length > 0 && (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([...daemons, newTarget(7627 + daemons.length)])
            }
          >
            <Plus />
            {m.automation_daemon_add()}
          </Button>
        </div>
      )}
      <p className={hintClass}>{m.automation_daemon_hint()}</p>
    </>
  )
}

function DaemonFields({
  index,
  target,
  configOptions,
  onChange,
  onRemove,
}: {
  index: number
  target: DaemonTarget
  configOptions: Array<{ name: string; path: string }>
  onChange: (changes: Partial<DaemonTarget>) => void
  onRemove?: () => void
}) {
  const [check, setCheck] = useState<DaemonCheck | null>(null)
  const [testing, setTesting] = useState(false)
  const daemon = target
  const id = (field: string) => `daemon-${index}-${field}`

  const handleTest = async () => {
    setTesting(true)
    try {
      setCheck(await engineApi.test(target))
    } catch (error) {
      setCheck({ ok: false, error: errorMessage(error), warnings: [] })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-background/60 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`${fieldClass} sm:col-span-2`}>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={id('config')}>{m.automation_daemon_config()}</Label>
            {onRemove && (
              <Button variant="ghost" size="sm" onClick={onRemove}>
                <Trash2 />
                {m.automation_daemon_remove()}
              </Button>
            )}
          </div>
          <Select
            id={id('config')}
            size="sm"
            value={daemon.configPath}
            onChange={(configPath) => onChange({ configPath })}
            options={[
              ...(daemon.configPath
                ? []
                : [{ value: '', label: m.automation_daemon_config_none() }]),
              ...configOptions.map((entry) => ({
                value: entry.path,
                label: entry.name,
                hint: entry.path,
              })),
            ]}
          />
        </div>
        <div className={`${fieldClass} sm:col-span-2`}>
          <Label htmlFor={id('url')}>{m.automation_daemon_url()}</Label>
          <Input
            id={id('url')}
            type="url"
            value={daemon.url}
            onChange={(e) => onChange({ url: e.target.value })}
            placeholder="http://127.0.0.1:7627"
            className="bg-background font-mono"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor={id('username')}>
            {m.automation_daemon_username()}
          </Label>
          <Input
            id={id('username')}
            value={daemon.username}
            onChange={(e) => onChange({ username: e.target.value })}
            autoComplete="off"
            className="bg-background"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor={id('password')}>
            {m.automation_daemon_password()}
          </Label>
          <Input
            id={id('password')}
            type="password"
            value={daemon.password}
            onChange={(e) => onChange({ password: e.target.value })}
            autoComplete="new-password"
            className="bg-background"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleTest}
            disabled={testing || !daemon.url}
          >
            <Plug />
            {testing
              ? m.automation_daemon_testing()
              : m.automation_daemon_test()}
          </Button>
        </div>
        {check?.ok && (
          <p className="text-xs font-medium text-green-700">
            ✓{' '}
            {m.automation_daemon_connected({
              daemon: check.daemonVersion ?? '?',
              engine: check.engineVersion ?? '?',
              conf: check.engineConf ?? '?',
            })}
          </p>
        )}
        {check && !check.ok && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription className="text-inherit">
              {m.automation_daemon_failed({ error: check.error ?? '' })}
            </AlertDescription>
          </Alert>
        )}
        {check?.warnings.map((warning) => (
          <Alert key={warning} variant="warning">
            <AlertCircle />
            <AlertDescription className="text-inherit">
              {DAEMON_WARNING[warning]()}
            </AlertDescription>
          </Alert>
        ))}
      </div>
    </div>
  )
}
