import type { LastRun, SnapRaidStatus } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { getArrayHealth, protectedAsOf } from '../array-health'

const DAY = 24 * 60 * 60 * 1000
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()
const run = (days: number): LastRun => ({
  timestamp: ago(days),
  result: 'ok',
  logFile: '',
})
const status = { hasErrors: false, diskIssues: [] } as unknown as SnapRaidStatus
const health = (lastSync: LastRun, nothingToSync?: string | null) =>
  getArrayHealth({
    status,
    isStatusError: false,
    isBusy: false,
    lastSync,
    lastScrub: run(1),
    nothingToSync,
  })

describe('sync overdue (#92)', () => {
  it('flags an old sync when nothing says the files are unchanged', () => {
    expect(health(run(9))).toMatchObject({
      health: 'attention',
      syncOverdue: 9,
    })
  })

  it('counts a later diff without changes as protected', () => {
    expect(health(run(9), ago(1))).toMatchObject({
      health: 'healthy',
      syncOverdue: undefined,
    })
    // An old clean diff ages like a sync
    expect(health(run(20), ago(9)).syncOverdue).toBe(9)
  })

  it('ignores a clean diff from before the last sync', () => {
    // run() reads the clock: a second call may be a millisecond later
    const sync = run(2)
    expect(protectedAsOf(sync, ago(5))?.timestamp).toBe(sync.timestamp)
  })

  it('rounds the days like the tile does', () => {
    // 8.6 days: the tile says "9 days ago", so the notice must too
    expect(health(run(8.6)).syncOverdue).toBe(9)
  })
})
