import { expect, it } from 'vitest'
import { hasProtectionSchedule } from '../ProtectionChecklist'

it('needs both sync and scrub, in one schedule or two, switched on', () => {
  const sync = { enabled: true, command: 'sync' as const }
  const scrub = { enabled: true, command: 'scrub' as const }
  expect(hasProtectionSchedule([sync])).toBe(false)
  expect(hasProtectionSchedule([scrub])).toBe(false)
  expect(hasProtectionSchedule([sync, scrub])).toBe(true)
  expect(hasProtectionSchedule([sync, { ...scrub, enabled: false }])).toBe(
    false,
  )
  expect(hasProtectionSchedule([{ ...sync, scrubAfter: [] }])).toBe(true)
})
