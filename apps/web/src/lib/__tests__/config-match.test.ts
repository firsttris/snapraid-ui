import { describe, expect, it } from 'vitest'
import { belongsTo, findConfigByFile } from '../config-match'

const configs = [
  { path: '/mnt/a/snapraid.conf' },
  { path: '/mnt/b/snapraid.conf' },
  // Relative to the data folder
  { path: 'snapraid.conf' },
  { path: './nas/snapraid.conf' },
]
const match = (path: string) => findConfigByFile(configs, path)?.path

describe('findConfigByFile', () => {
  it('tells arrays with the same file name apart', () => {
    expect(match('/mnt/b/snapraid.conf')).toBe('/mnt/b/snapraid.conf')
  })

  it('finds a config stored with a relative path, the closest one', () => {
    expect(match('/app/snapraid/snapraid.conf')).toBe('snapraid.conf')
    expect(match('/app/snapraid/nas/snapraid.conf')).toBe('./nas/snapraid.conf')
  })

  it('finds nothing for a config that is not listed', () => {
    expect(match('/app/snapraid/other.conf')).toBeUndefined()
  })
})

describe('belongsTo', () => {
  it('compares paths, not file names', () => {
    const of = (path: string) =>
      belongsTo(configs, path, '/mnt/b/snapraid.conf')
    expect(of('/mnt/b/snapraid.conf')).toBe(true)
    expect(of('/mnt/a/snapraid.conf')).toBe(false)
  })

  it('matches the resolved path of a relative config', () => {
    const path = '/app/snapraid/snapraid.conf'
    expect(belongsTo(configs, path, 'snapraid.conf')).toBe(true)
    expect(belongsTo(configs, path, '/mnt/a/snapraid.conf')).toBe(false)
  })
})
