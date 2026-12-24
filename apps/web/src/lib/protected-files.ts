/**
 * The folder and its parents, for the breadcrumb: 'a/b' -> ['a', 'a/b']
 */
export const folderTrail = (folder: string): string[] =>
  folder
    .split('/')
    .filter(Boolean)
    .map((_, index, parts) => parts.slice(0, index + 1).join('/'))
