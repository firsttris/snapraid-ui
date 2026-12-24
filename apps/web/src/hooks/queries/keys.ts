export const queryKeys = {
  session: ['auth-session'] as const,
  config: ['config'] as const,
  // Below `config`, so invalidating the config refreshes the checks too
  configChecks: ['config', 'check'] as const,
  snapraidConfig: (path: string) => ['snapraid-config', path] as const,
  currentJob: ['current-job'] as const,
  status: ['status'] as const,
  lastRuns: (path: string) => ['last-runs', path] as const,
  parityUsage: (path: string) => ['parity-usage', path] as const,
  dataDiskUsage: (path: string) => ['data-disk-usage', path] as const,
  usageHistory: (path: string, readAt: string) =>
    ['usage-history', path, readAt] as const,
  probe: (path: string) => ['probe', path] as const,
  smart: (path: string) => ['smart', path] as const,
  selfTests: (path: string) => ['smart-selftest', path] as const,
  smartHistory: (path: string, readAt: string) =>
    ['smart-history', path, readAt] as const,
  logs: ['logs'] as const,
  logContent: (filename: string) => ['log-content', filename] as const,
  filesystem: (path: string | undefined, filter: 'conf' | 'directories') =>
    ['filesystem', path, filter] as const,
  fileContent: (path: string) => ['file-content', path] as const,
  schedules: ['schedules'] as const,
  notifications: ['notifications'] as const,
  maintenance: ['maintenance'] as const,
  homeAssistant: ['home-assistant'] as const,
  dockerContainers: (socketPath: string) =>
    ['maintenance', 'containers', socketPath] as const,
  spindown: ['maintenance', 'spindown'] as const,
  engine: ['engine'] as const,
  diskReplacement: (path: string) => ['disk-replacement', path] as const,
  schedule: (id: string) => ['schedule', id] as const,
}

// ====================
// Auth
// ====================
