import type { HomeAssistantSettings } from '@shared/types'
import { Plug } from 'lucide-react'
import { useState } from 'react'
import { homeAssistantApi } from '../../lib/api/home-assistant'
import * as m from '../../paraglide/messages'
import { errorMessage } from '../Feedback'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { fieldClass, hintClass } from './SectionCard'

export function HomeAssistantFields({
  settings,
  onChange,
}: {
  settings: HomeAssistantSettings
  onChange: (changes: Partial<HomeAssistantSettings>) => void
}) {
  const [check, setCheck] = useState<{ ok: boolean; error?: string } | null>(
    null,
  )
  const [testing, setTesting] = useState(false)

  const handleTest = async () => {
    setTesting(true)
    try {
      setCheck(await homeAssistantApi.test(settings))
    } catch (error) {
      setCheck({ ok: false, error: errorMessage(error) })
    } finally {
      setTesting(false)
    }
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`${fieldClass} sm:col-span-2`}>
          <Label htmlFor="ha-url">{m.automation_ha_url()}</Label>
          <Input
            id="ha-url"
            value={settings.url}
            onChange={(e) => onChange({ url: e.target.value })}
            placeholder="mqtt://homeassistant.local:1883"
            className="bg-background font-mono"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor="ha-username">{m.automation_ha_username()}</Label>
          <Input
            id="ha-username"
            value={settings.username}
            onChange={(e) => onChange({ username: e.target.value })}
            autoComplete="off"
            className="bg-background"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor="ha-password">{m.automation_ha_password()}</Label>
          <Input
            id="ha-password"
            type="password"
            value={settings.password}
            onChange={(e) => onChange({ password: e.target.value })}
            autoComplete="new-password"
            className="bg-background"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor="ha-prefix">{m.automation_ha_prefix()}</Label>
          <Input
            id="ha-prefix"
            value={settings.discoveryPrefix}
            onChange={(e) => onChange({ discoveryPrefix: e.target.value })}
            className="bg-background font-mono"
          />
        </div>
        <div className={fieldClass}>
          <Label htmlFor="ha-topic">{m.automation_ha_topic()}</Label>
          <Input
            id="ha-topic"
            value={settings.baseTopic}
            onChange={(e) => onChange({ baseTopic: e.target.value })}
            className="bg-background font-mono"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleTest}
            disabled={testing || !settings.url}
          >
            <Plug />
            {testing ? m.automation_daemon_testing() : m.automation_ha_test()}
          </Button>
        </div>
        {check?.ok && (
          <p className="text-xs font-medium text-green-700">
            ✓ {m.automation_ha_test_ok()}
          </p>
        )}
        {check && !check.ok && (
          <p className="text-xs font-medium text-red-700">
            {m.automation_daemon_failed({ error: check.error ?? '' })}
          </p>
        )}
      </div>
      <p className={hintClass}>{m.automation_ha_hint()}</p>
    </>
  )
}
