export interface LineChange {
  kind: 'back' | 'gone'
  line: string
}

const settings = (content: string) =>
  content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

/**
 * What going back to an earlier snapraid.conf changes: the lines that come back and the ones that go.
 * Their order does not matter to SnapRAID, so moved lines are no change.
 */
export const linesToRestore = (
  current: string,
  earlier: string,
): LineChange[] => {
  const now = new Set(settings(current))
  const then = new Set(settings(earlier))
  return [
    ...[...then]
      .filter((line) => !now.has(line))
      .map((line): LineChange => ({ kind: 'back', line })),
    ...[...now]
      .filter((line) => !then.has(line))
      .map((line): LineChange => ({ kind: 'gone', line })),
  ]
}
