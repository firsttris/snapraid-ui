import { describe, expect, it } from 'vitest'
import { folderTrail } from '../protected-files'

describe('folderTrail', () => {
  it('lists the folder and its parents', () => {
    expect(folderTrail('a/b/c')).toEqual(['a', 'a/b', 'a/b/c'])
    expect(folderTrail('')).toEqual([])
  })
})
