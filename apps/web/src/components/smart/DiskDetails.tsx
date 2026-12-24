import type {
  SmartAttribute,
  SmartDiskInfo,
  SmartHistoryPoint,
} from '@shared/types'
import { lazy, Suspense, useState } from 'react'
import {
  type useSelfTests,
  useSetSmartIgnore,
  useSnapRaidConfig,
} from '../../hooks/queries'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { errorMessage, useFeedback } from '../Feedback'
import { SmartSelfTest } from '../SmartSelfTest'
import { hasSmartHistory } from '../smartHistory'
import { Card } from '../ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import {
  AttributeTable,
  type IgnoredAttribute,
  IgnoredAttributes,
} from './AttributeTable'
import { DETAILS_ID } from './smart-display'

// chart.js is only loaded once the history tab is opened
const SmartHistoryCharts = lazy(() =>
  import('../SmartHistoryCharts').then((module) => ({
    default: module.SmartHistoryCharts,
  })),
)

type DetailTab = 'attributes' | 'history' | 'selftest'

export const DiskDetails = ({
  disk,
  history,
  configPath,
  selfTests,
}: {
  disk: SmartDiskInfo
  history: SmartHistoryPoint[] | undefined
  configPath: string
  selfTests: ReturnType<typeof useSelfTests>
}) => {
  const [tab, setTab] = useState<DetailTab>('attributes')
  const attributes = disk.attributes ?? []
  const { confirm, toast } = useFeedback()
  const { data: config } = useSnapRaidConfig(configPath || undefined)
  const smartIgnore = useSetSmartIgnore()
  const ignored: IgnoredAttribute[] = (config?.smartIgnore ?? [])
    .filter((rule) => rule.disk === disk.name || rule.disk === '*')
    .flatMap((rule) =>
      rule.attributes.map((attribute) => ({ disk: rule.disk, attribute })),
    )
  const setIgnored = async (rule: IgnoredAttribute, ignore: boolean) => {
    try {
      await smartIgnore.mutateAsync({ configPath, ...rule, ignore })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
  const ignoreAttribute = async (attribute: SmartAttribute) => {
    const confirmed = await confirm({
      title: m.smart_ignore_confirm_title({ name: attribute.name }),
      message: m.smart_ignore_confirm({
        name: attribute.name,
        disk: disk.name,
      }),
      confirmLabel: m.smart_ignore(),
    })
    if (confirmed) {
      await setIgnored({ disk: disk.name, attribute: attribute.name }, true)
    }
  }
  const tabs: DetailTab[] = [
    ...(attributes.length > 0 ? (['attributes'] as const) : []),
    ...(hasSmartHistory(history) ? (['history'] as const) : []),
    'selftest' as const,
  ]
  // Another disk may lack the tab that was open
  const current = tabs.includes(tab) ? tab : tabs[0]

  const facts = [
    disk.family,
    disk.serial && `${m.smart_monitor_serial()} ${disk.serial}`,
    disk.powerOnHours !== undefined &&
      `${disk.powerOnHours.toLocaleString(getLocale())} ${m.smart_monitor_hours()} (${m.smart_monitor_power_on_hours()})`,
  ].filter(Boolean)

  return (
    <Card id={DETAILS_ID} className="scroll-mt-4 gap-0 overflow-hidden py-0">
      <Tabs
        value={current}
        onValueChange={(value) => setTab(value as DetailTab)}
        className="gap-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">
              {disk.name}
              {current === 'attributes' && (
                <>
                  {' · '}
                  {m.smart_monitor_attributes()}
                  <span className="ml-1 font-normal text-muted-foreground">
                    ({attributes.length})
                  </span>
                </>
              )}
            </h2>
            {facts.length > 0 && (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {facts.join(' · ')}
              </p>
            )}
          </div>
          {tabs.length > 0 && (
            <TabsList className="max-w-full justify-start overflow-x-auto">
              {tabs.includes('attributes') && (
                <TabsTrigger value="attributes">
                  {m.smart_monitor_attributes()}
                </TabsTrigger>
              )}
              {tabs.includes('history') && (
                <TabsTrigger value="history">
                  {m.smart_history_title({
                    days: String(history?.length ?? 0),
                  })}
                </TabsTrigger>
              )}
              <TabsTrigger value="selftest">{m.selftest_tab()}</TabsTrigger>
            </TabsList>
          )}
        </div>

        {!tabs.includes('attributes') && !tabs.includes('history') && (
          <p className="border-t px-5 py-4 text-sm text-muted-foreground">
            {disk.standby
              ? m.smart_monitor_standby_hint()
              : m.smart_reason_unreadable()}
          </p>
        )}

        <TabsContent value="attributes" className="border-t">
          <AttributeTable disk={disk} onIgnore={ignoreAttribute} />
          {ignored.length > 0 && (
            <IgnoredAttributes
              ignored={ignored}
              onStop={(rule) => setIgnored(rule, false)}
            />
          )}
        </TabsContent>

        <TabsContent value="history" className="border-t p-5">
          <Suspense fallback={null}>
            <SmartHistoryCharts points={history} />
          </Suspense>
        </TabsContent>

        <TabsContent value="selftest" className="border-t">
          <SmartSelfTest
            configPath={configPath}
            test={selfTests.data?.find((test) => test.disk === disk.name)}
            loading={selfTests.isLoading}
            powerOnHours={disk.powerOnHours}
            onRefresh={() => selfTests.refetch()}
            refreshing={selfTests.isFetching}
          />
        </TabsContent>
      </Tabs>
    </Card>
  )
}
