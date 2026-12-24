import { expect, it } from 'vitest'
import { linesToRestore } from '../config-diff'

it('lists the lines that come back and the ones that go, not moved or empty ones', () => {
  const current = 'data d1 /mnt/d1\nexclude /tmp/\nparity /mnt/p\n'
  const earlier = 'parity /mnt/p\n\ndata d1 /mnt/d1\ndata d2 /mnt/d2\n'
  expect(linesToRestore(current, earlier)).toEqual([
    { kind: 'back', line: 'data d2 /mnt/d2' },
    { kind: 'gone', line: 'exclude /tmp/' },
  ])
  expect(linesToRestore(current, current)).toEqual([])
})
