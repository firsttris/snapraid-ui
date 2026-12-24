import type {
  DockerContainer,
  MaintenanceSettings,
  SnapRaidCommand,
} from '@shared/types'
import { AlertCircle } from 'lucide-react'
import { useDockerContainers } from '../../hooks/queries'
import { getCommandLabel } from '../../lib/commands'
import * as m from '../../paraglide/messages'
import { Alert, AlertDescription } from '../ui/alert'
import { Badge } from '../ui/badge'
import { Checkbox } from '../ui/checkbox'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { fieldClass, hintClass } from './SectionCard'

// The jobs that read the array, in the order they usually run
const PAUSABLE_COMMANDS: SnapRaidCommand[] = [
  'touch',
  'sync',
  'scrub',
  'check',
  'fix',
]

export function DockerPauseFields({
  settings,
  onChange,
}: {
  settings: MaintenanceSettings['dockerPause']
  onChange: (changes: Partial<MaintenanceSettings['dockerPause']>) => void
}) {
  const { data: report, isFetching } = useDockerContainers(
    settings.socketPath,
    true,
  )
  const known = new Set(report?.containers.map((container) => container.name))
  // Picked before, but gone from the socket (removed or renamed)
  const missing = settings.containers.filter((name) => !known.has(name))

  const toggleContainer = (name: string, checked: boolean) =>
    onChange({
      containers: checked
        ? [...settings.containers, name]
        : settings.containers.filter((picked) => picked !== name),
    })

  const toggleCommand = (command: SnapRaidCommand, checked: boolean) =>
    onChange({
      commands: checked
        ? PAUSABLE_COMMANDS.filter(
            (c) => c === command || settings.commands.includes(c),
          )
        : settings.commands.filter((c) => c !== command),
    })

  return (
    <>
      <div className={fieldClass}>
        <Label htmlFor="docker-socket">{m.automation_docker_socket()}</Label>
        <Input
          id="docker-socket"
          value={settings.socketPath}
          onChange={(e) => onChange({ socketPath: e.target.value })}
          className="max-w-md bg-background font-mono"
        />
        {isFetching && !report ? (
          <p className={hintClass}>{m.automation_docker_checking()}</p>
        ) : report?.available ? (
          <p className="text-xs font-medium text-green-700">
            ✓{' '}
            {m.automation_docker_connected({
              count: report.containers.length,
            })}
          </p>
        ) : (
          report && (
            <Alert variant="warning">
              <AlertCircle />
              <AlertDescription className="text-inherit">
                <p>
                  {m.automation_docker_unavailable({
                    error: report.error ?? '',
                  })}
                </p>
                <p>{m.automation_docker_mount_hint()}</p>
                <pre className="mt-1 rounded-md bg-background/70 px-3 py-2 font-mono text-xs">
                  {`volumes:\n  - ${settings.socketPath || '/var/run/docker.sock'}:/var/run/docker.sock`}
                </pre>
              </AlertDescription>
            </Alert>
          )
        )}
      </div>

      {report?.available && (
        <div className={fieldClass}>
          <span className="text-sm font-medium">
            {m.automation_docker_containers()}
          </span>
          {report.containers.length === 0 && missing.length === 0 ? (
            <p className={hintClass}>{m.automation_docker_none()}</p>
          ) : (
            <div className="grid gap-1.5 rounded-lg border bg-background p-2 sm:grid-cols-2">
              {report.containers.map((container) => (
                <ContainerOption
                  key={container.id}
                  container={container}
                  checked={settings.containers.includes(container.name)}
                  onCheckedChange={(checked) =>
                    toggleContainer(container.name, checked)
                  }
                />
              ))}
              {missing.map((name) => (
                <ContainerOption
                  key={name}
                  container={{ id: name, name, image: '', state: '' }}
                  missing
                  checked
                  onCheckedChange={(checked) => toggleContainer(name, checked)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className={fieldClass}>
        <span className="text-sm font-medium">
          {m.automation_docker_commands()}
        </span>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {PAUSABLE_COMMANDS.map((command) => (
            <Label
              key={command}
              className="flex items-center gap-2 font-normal"
            >
              <Checkbox
                checked={settings.commands.includes(command)}
                onCheckedChange={(checked) =>
                  toggleCommand(command, checked === true)
                }
              />
              {getCommandLabel(command)}
            </Label>
          ))}
        </div>
      </div>
      <p className={hintClass}>{m.automation_docker_hint()}</p>
    </>
  )
}

const STATE_BADGE: Record<string, 'success' | 'secondary' | 'warning'> = {
  running: 'success',
  paused: 'warning',
}

// Docker's own states, the rare ones (created, restarting, dead) stay as Docker names them
const STATE_LABEL: Record<string, () => string> = {
  running: m.automation_state_running,
  paused: m.automation_state_paused,
  exited: m.automation_state_exited,
}

function ContainerOption({
  container,
  checked,
  missing = false,
  onCheckedChange,
}: {
  container: DockerContainer
  checked: boolean
  missing?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Label
      className={`flex items-center gap-3 rounded-md px-2 py-1.5 font-normal hover:bg-muted/60 ${container.self ? 'opacity-60' : ''}`}
      title={container.self ? m.automation_docker_self() : container.image}
    >
      <Checkbox
        checked={checked}
        disabled={container.self}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{container.name}</span>
        <span className="block truncate font-mono text-xs text-muted-foreground">
          {container.self
            ? m.automation_docker_self()
            : missing
              ? m.automation_docker_missing()
              : container.image}
        </span>
      </span>
      {container.state && (
        <Badge variant={STATE_BADGE[container.state] ?? 'secondary'}>
          {STATE_LABEL[container.state]?.() ?? container.state}
        </Badge>
      )}
    </Label>
  )
}
