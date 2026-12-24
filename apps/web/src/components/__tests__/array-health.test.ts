import type { DiskIssue, SnapRaidStatus } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { getArrayHealth } from '../../lib/array-health'

const status = (diskIssues: DiskIssue[] = [], hasErrors = false) =>
  ({
    hasErrors,
    parityUpToDate: true,
    newFiles: 0,
    modifiedFiles: 0,
    deletedFiles: 0,
    diskIssues,
    rawOutput: '',
  }) as SnapRaidStatus

const health = (input: Partial<Parameters<typeof getArrayHealth>[0]>) =>
  getArrayHealth({
    status: status(),
    isStatusError: false,
    isBusy: false,
    lastSync: null,
    lastScrub: null,
    ...input,
  }).health

const empty: DiskIssue = {
  disk: 'd1',
  type: 'data',
  kind: 'empty',
  path: '/mnt/d1',
  files: 3,
}
const changed: DiskIssue = {
  disk: 'd2',
  type: 'data',
  kind: 'uuid_changed',
  path: '/mnt/d2',
}

describe('getArrayHealth', () => {
  it('a missing or empty disk comes first, even before bad blocks', () => {
    expect(health({ status: status([empty], true) })).toBe('degraded')
  })

  it('something SMART found is worth a look, after what needs doing', () => {
    expect(health({ smartWatch: ['d3'] })).toBe('watch')
    expect(health({ smartWatch: ['d3'], smartCritical: ['d4'] })).toBe(
      'failing',
    )
    expect(health({ smartWatch: ['d3'], status: status([], true) })).toBe(
      'errors',
    )
  })

  it('a failed scrub is not all good, one with warnings is', () => {
    const scrub = (result: 'error' | 'warning') =>
      health({
        lastScrub: {
          timestamp: new Date().toISOString(),
          result,
          logFile: 'scrub.log',
        },
      })
    expect(scrub('error')).toBe('scrub_failed')
    expect(scrub('warning')).toBe('healthy')
  })

  it('a failing disk outranks bad blocks', () => {
    expect(health({ status: status([], true), smartCritical: ['d3'] })).toBe(
      'failing',
    )
  })

  it('a changed filesystem alone is only worth a look', () => {
    expect(health({ status: status([changed]) })).toBe('disk_changed')
    expect(health({ status: status([changed], true) })).toBe('errors')
  })

  it('healthy without issues', () => {
    expect(health({})).toBe('healthy')
  })
})
