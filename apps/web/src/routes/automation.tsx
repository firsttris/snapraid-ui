import type {
  EngineSettings,
  HomeAssistantSettings,
  MaintenanceSettings,
} from '@shared/types'
import { createFileRoute } from '@tanstack/react-router'
import {
  Activity,
  AlertCircle,
  Bot,
  Container,
  House,
  Moon,
  Plug,
} from 'lucide-react'
import { useState } from 'react'
import {
  McpFields,
  MetricsFields,
  newToken,
} from '../components/automation/AccessFields'
import { DaemonList, newTarget } from '../components/automation/DaemonFields'
import { DockerPauseFields } from '../components/automation/DockerPauseFields'
import { HomeAssistantFields } from '../components/automation/HomeAssistantFields'
import { SectionCard } from '../components/automation/SectionCard'
import { SpindownFields } from '../components/automation/SpindownFields'
import { errorMessage, useFeedback } from '../components/Feedback'
import { PageLayout } from '../components/PageLayout'
import { SaveBar } from '../components/SaveBar'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import {
  useEngineSettings,
  useHomeAssistant,
  useMaintenanceSettings,
  useSaveEngineSettings,
  useSaveHomeAssistant,
  useSaveMaintenanceSettings,
} from '../hooks/queries'
import * as m from '../paraglide/messages'

export const Route = createFileRoute('/automation')({
  component: AutomationPage,
})

function AutomationPage() {
  const maintenance = useMaintenanceSettings()
  const engine = useEngineSettings()
  const homeAssistant = useHomeAssistant()
  const isLoading =
    maintenance.isLoading || engine.isLoading || homeAssistant.isLoading
  const error = maintenance.error ?? engine.error ?? homeAssistant.error

  return (
    <PageLayout
      title={m.nav_automation()}
      description={<p className="max-w-3xl">{m.automation_intro()}</p>}
    >
      {isLoading && (
        <p className="text-sm text-muted-foreground">{m.common_loading()}</p>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      )}
      {maintenance.data && engine.data && homeAssistant.data && (
        <AutomationForm
          initial={maintenance.data}
          initialEngine={engine.data}
          daemonActive={engine.data.active === 'daemon'}
          initialHomeAssistant={homeAssistant.data.settings}
          homeAssistantConnected={homeAssistant.data.status.connected}
        />
      )}
    </PageLayout>
  )
}

// The engine settings without the server's note which engine runs
const engineSettingsOf = ({
  mode,
  daemons,
}: EngineSettings): EngineSettings => ({
  mode,
  daemons,
})

function AutomationForm({
  initial,
  initialEngine,
  daemonActive,
  initialHomeAssistant,
  homeAssistantConnected,
}: {
  initial: MaintenanceSettings
  initialEngine: EngineSettings
  daemonActive: boolean
  initialHomeAssistant: HomeAssistantSettings
  homeAssistantConnected: boolean
}) {
  const { toast } = useFeedback()
  const save = useSaveMaintenanceSettings()
  const saveEngine = useSaveEngineSettings()
  const saveHomeAssistant = useSaveHomeAssistant()
  const [homeAssistant, setHomeAssistant] = useState(initialHomeAssistant)
  const [savedHomeAssistant, setSavedHomeAssistant] =
    useState(initialHomeAssistant)
  const homeAssistantDirty =
    JSON.stringify(homeAssistant) !== JSON.stringify(savedHomeAssistant)
  const [settings, setSettings] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [engine, setEngine] = useState(engineSettingsOf(initialEngine))
  const [savedEngine, setSavedEngine] = useState(
    engineSettingsOf(initialEngine),
  )
  const maintenanceDirty = JSON.stringify(settings) !== JSON.stringify(saved)
  const engineDirty = JSON.stringify(engine) !== JSON.stringify(savedEngine)
  const dirty = maintenanceDirty || engineDirty || homeAssistantDirty
  const pending =
    save.isPending || saveEngine.isPending || saveHomeAssistant.isPending

  const update = <K extends keyof MaintenanceSettings>(
    section: K,
    changes: Partial<MaintenanceSettings[K]>,
  ) => setSettings((s) => ({ ...s, [section]: { ...s[section], ...changes } }))

  const handleSave = async () => {
    try {
      if (maintenanceDirty) {
        const result = await save.mutateAsync(settings)
        setSettings(result)
        setSaved(result)
      }
      if (engineDirty) {
        const result = engineSettingsOf(await saveEngine.mutateAsync(engine))
        setEngine(result)
        setSavedEngine(result)
      }
      if (homeAssistantDirty) {
        const { settings } = await saveHomeAssistant.mutateAsync(homeAssistant)
        setHomeAssistant(settings)
        setSavedHomeAssistant(settings)
      }
      toast.success(m.automation_saved())
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <SectionCard
        icon={<Container />}
        iconClass="bg-sky-50 text-sky-700"
        title={m.automation_docker_title()}
        description={m.automation_docker_desc()}
        enabled={settings.dockerPause.enabled}
        onToggle={(enabled) => update('dockerPause', { enabled })}
      >
        <DockerPauseFields
          settings={settings.dockerPause}
          onChange={(changes) => update('dockerPause', changes)}
        />
      </SectionCard>

      <SectionCard
        icon={<Moon />}
        iconClass="bg-indigo-50 text-indigo-700"
        title={m.automation_spindown_title()}
        description={m.automation_spindown_desc()}
        enabled={settings.spindown.enabled}
        onToggle={(enabled) => update('spindown', { enabled })}
      >
        <SpindownFields
          settings={settings.spindown}
          active={saved.spindown.enabled}
          onChange={(changes) => update('spindown', changes)}
        />
      </SectionCard>

      <SectionCard
        icon={<Activity />}
        iconClass="bg-orange-50 text-orange-700"
        title={m.automation_metrics_title()}
        description={m.automation_metrics_desc()}
        enabled={settings.metrics.enabled}
        onToggle={(enabled) =>
          // A token from the start, the metrics name disks and paths
          update('metrics', {
            enabled,
            token: settings.metrics.token || newToken(),
          })
        }
      >
        <MetricsFields
          settings={settings.metrics}
          onChange={(changes) => update('metrics', changes)}
        />
      </SectionCard>

      <SectionCard
        icon={<Bot />}
        iconClass="bg-violet-50 text-violet-700"
        title={m.automation_mcp_title()}
        description={m.automation_mcp_desc()}
        enabled={settings.mcp.enabled}
        onToggle={(enabled) =>
          // Never without a token, the endpoint starts jobs
          update('mcp', {
            enabled,
            token: settings.mcp.token || newToken(),
          })
        }
      >
        <McpFields
          settings={settings.mcp}
          onChange={(changes) => update('mcp', changes)}
        />
      </SectionCard>

      <SectionCard
        icon={<House />}
        iconClass="bg-cyan-50 text-cyan-700"
        title={m.automation_ha_title()}
        badge={
          savedHomeAssistant.enabled &&
          (homeAssistantConnected ? (
            <Badge variant="success">{m.automation_ha_connected()}</Badge>
          ) : (
            <Badge variant="warning">{m.automation_ha_disconnected()}</Badge>
          ))
        }
        description={m.automation_ha_desc()}
        enabled={homeAssistant.enabled}
        onToggle={(enabled) => setHomeAssistant((s) => ({ ...s, enabled }))}
      >
        <HomeAssistantFields
          settings={homeAssistant}
          onChange={(changes) =>
            setHomeAssistant((s) => ({ ...s, ...changes }))
          }
        />
      </SectionCard>

      <SectionCard
        icon={<Plug />}
        iconClass="bg-amber-50 text-amber-700"
        title={m.automation_daemon_title()}
        badge={
          <>
            <Badge variant="warning">{m.automation_daemon_badge()}</Badge>
            {daemonActive && (
              <Badge variant="success">{m.automation_daemon_active()}</Badge>
            )}
          </>
        }
        description={m.automation_daemon_desc()}
        enabled={engine.mode === 'daemon'}
        onToggle={(enabled) =>
          setEngine((s) => ({
            mode: enabled ? 'daemon' : 'cli',
            // Most hosts run one daemon, its form is there right away
            daemons:
              enabled && s.daemons.length === 0 ? [newTarget(7627)] : s.daemons,
          }))
        }
      >
        <DaemonList
          daemons={engine.daemons}
          onChange={(daemons) => setEngine((s) => ({ ...s, daemons }))}
        />
      </SectionCard>

      <SaveBar hint={dirty && m.automation_unsaved()}>
        <Button
          variant="outline"
          onClick={() => {
            setSettings(saved)
            setEngine(savedEngine)
            setHomeAssistant(savedHomeAssistant)
          }}
          disabled={!dirty || pending}
        >
          {m.common_cancel()}
        </Button>
        <Button onClick={handleSave} disabled={!dirty || pending}>
          {m.common_save()}
        </Button>
      </SaveBar>
    </div>
  )
}
