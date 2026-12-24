import { attributeInfo, temperatureRaw } from '@shared/smart-attributes'
import { attributeLevel } from '@shared/smart-health'
import type { SmartAttribute, SmartDiskInfo } from '@shared/types'
import { EyeOff } from 'lucide-react'
import { useState } from 'react'
import { ATTRIBUTE_TEXT } from '../../lib/smart-attributes'
import { cn } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table'
import {
  ATTRIBUTE_ROW_STYLES,
  LEVEL_LABEL,
  LEVEL_STYLES,
} from './smart-display'

/**
 * The attributes in plain words: what each measures and whether the value is fine; the ones
 * that say something about the disk's health first, the rest on request
 */
// Their raw value packs the current, lowest and highest temperature
const TEMPERATURE_KEYS = new Set(['temperature', 'airflow_temperature'])

const RawValue = ({
  raw,
  temperature,
}: {
  raw: string
  temperature: boolean
}) => {
  const reading = temperature ? temperatureRaw(raw) : undefined
  if (!reading) return raw
  return (
    <span title={raw}>
      {m.smart_attr_temp_raw({ celsius: reading.current })}
      {reading.min !== undefined && reading.max !== undefined && (
        <span className="block text-xs whitespace-nowrap text-muted-foreground">
          {m.smart_attr_temp_range({ min: reading.min, max: reading.max })}
        </span>
      )}
    </span>
  )
}

export const AttributeTable = ({
  disk,
  onIgnore,
}: {
  disk: SmartDiskInfo
  onIgnore: (attribute: SmartAttribute) => void
}) => {
  const [showAll, setShowAll] = useState(false)
  const rows = (disk.attributes ?? []).map((attribute) => ({
    attribute,
    level: attributeLevel(attribute, disk),
    info: attributeInfo(attribute),
  }))
  const important = rows.filter(
    ({ level, info }) => level !== 'ok' || info?.important,
  )
  const others = rows.filter((row) => !important.includes(row))
  const shown = showAll ? [...important, ...others] : important

  return (
    <>
      <Table className="min-w-[720px]">
        <TableHeader>
          <TableRow>
            <TableHead>{m.smart_attr_col_attribute()}</TableHead>
            <TableHead className="text-right">
              {m.smart_monitor_value()}
            </TableHead>
            <TableHead className="text-right">
              {m.smart_monitor_worst()}
            </TableHead>
            <TableHead className="text-right">
              {m.smart_monitor_threshold()}
            </TableHead>
            <TableHead className="text-right">
              {m.smart_monitor_raw()}
            </TableHead>
            <TableHead>{m.smart_attr_col_assessment()}</TableHead>
            <TableHead className="w-0">
              <span className="sr-only">{m.smart_ignore()}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map(({ attribute, level, info }) => {
            const text = info && ATTRIBUTE_TEXT[info.key]
            return (
              <TableRow
                key={attribute.id}
                className={ATTRIBUTE_ROW_STYLES[level]}
              >
                <TableCell className="max-w-md whitespace-normal">
                  <div className="font-medium">
                    {text ? text.name() : attribute.name}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {attribute.id} · {attribute.name}
                  </div>
                  {text && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {text.description()}
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-right align-top font-mono tabular-nums">
                  {attribute.value}
                </TableCell>
                <TableCell className="text-right align-top font-mono tabular-nums">
                  {attribute.worst}
                </TableCell>
                <TableCell className="text-right align-top font-mono tabular-nums">
                  {attribute.threshold}
                </TableCell>
                <TableCell className="text-right align-top font-mono tabular-nums">
                  <RawValue
                    raw={attribute.raw}
                    temperature={TEMPERATURE_KEYS.has(info?.key ?? '')}
                  />
                </TableCell>
                <TableCell className="align-top" title={attribute.flag}>
                  {level === 'ok' ? (
                    <span className="text-xs text-muted-foreground">
                      {m.smart_attr_ok()}
                    </span>
                  ) : (
                    <Badge
                      variant="outline"
                      className={cn(
                        'border-transparent bg-card',
                        LEVEL_STYLES[level].text,
                      )}
                    >
                      {LEVEL_LABEL[level]()}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground"
                    title={m.smart_ignore()}
                    aria-label={m.smart_ignore_label({ name: attribute.name })}
                    onClick={() => onIgnore(attribute)}
                  >
                    <EyeOff className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
        <p className="text-xs text-muted-foreground">
          {m.smart_attr_values_hint()}
        </p>
        {others.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll
              ? m.smart_attr_show_important()
              : m.smart_attr_show_all({ count: others.length })}
          </Button>
        )}
      </div>
    </>
  )
}

export interface IgnoredAttribute {
  disk: string // The disk's name or "*" for all disks
  attribute: string
}

// SnapRAID leaves them out of its report, so they are listed here to be taken back
export const IgnoredAttributes = ({
  ignored,
  onStop,
}: {
  ignored: IgnoredAttribute[]
  onStop: (rule: IgnoredAttribute) => void
}) => (
  <div className="border-t px-5 py-3">
    <h3 className="text-sm font-medium">{m.smart_ignored_title()}</h3>
    <p className="text-xs text-muted-foreground">{m.smart_ignored_hint()}</p>
    <ul className="mt-2 space-y-1">
      {ignored.map((rule) => (
        <li
          key={`${rule.disk}:${rule.attribute}`}
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
        >
          <span>
            <span className="font-mono">{rule.attribute}</span>
            {rule.disk === '*' && (
              <span className="ml-2 text-xs text-muted-foreground">
                ({m.smart_ignored_all_disks()})
              </span>
            )}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onStop(rule)}>
            {m.smart_ignore_stop()}
          </Button>
        </li>
      ))}
    </ul>
  </div>
)
