/**
 * The configured array the backend means. It reports resolved paths, a config may be stored
 * relative to the data folder; several arrays often share the file name `snapraid.conf`.
 */
export const findConfigByFile = <T extends { path: string }>(
  configs: T[],
  path: string,
): T | undefined => {
  const exact = configs.find((c) => c.path === path)
  if (exact) return exact
  const relative = (stored: string) => stored.replace(/^(\.\/)+/, '')
  return configs
    .filter((c) => !c.path.startsWith('/'))
    .filter((c) => path.endsWith(`/${relative(c.path)}`))
    .sort((a, b) => relative(b.path).length - relative(a.path).length)[0]
}

/** Whether a path the backend reports or stores means this config */
export const belongsTo = (
  configs: { path: string }[],
  path: string,
  selected: string,
): boolean => findConfigByFile(configs, path)?.path === selected
