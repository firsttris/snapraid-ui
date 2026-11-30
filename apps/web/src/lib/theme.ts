import { useSyncExternalStore } from 'react'

export type ThemePreference = 'light' | 'dark' | 'system'
// Subtle transitions; none when the system asks to reduce motion
export type Motion = 'off' | 'subtle'

const THEME_KEY = 'snapraid-ui-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * Runs in <head> before the first paint, so a dark page never flashes light
 * and animations don't start under "reduce motion".
 * Keep in sync with the read and resolve functions below.
 */
export const THEME_INIT_SCRIPT = `(function(){var p;try{p=localStorage.getItem('${THEME_KEY}')}catch(e){}var d=p==='dark'||(p!=='light'&&window.matchMedia('${DARK_QUERY}').matches);var e=document.documentElement;e.dataset.theme=d?'dark':'light';e.dataset.motion=window.matchMedia('${REDUCED_MOTION_QUERY}').matches?'off':'subtle'})()`

// Storage may be unavailable (private mode, blocked site data), the settings then follow the system
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Only a convenience
  }
}

const readTheme = (): ThemePreference => {
  const stored = read(THEME_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

const resolveTheme = (preference: ThemePreference): 'light' | 'dark' =>
  preference === 'system'
    ? window.matchMedia(DARK_QUERY).matches
      ? 'dark'
      : 'light'
    : preference

// The system's "reduce motion" turns animations off
const systemMotion = (): Motion =>
  window.matchMedia(REDUCED_MOTION_QUERY).matches ? 'off' : 'subtle'

interface Settings {
  theme: ThemePreference
  resolvedTheme: 'light' | 'dark'
  motion: Motion
}

// SSR renders with the defaults, the init script already applied the stored settings
const SERVER_SETTINGS: Settings = {
  theme: 'system',
  resolvedTheme: 'light',
  motion: 'subtle',
}

let settings: Settings | null = null
const listeners = new Set<() => void>()

const apply = () => {
  if (!settings) return
  const root = document.documentElement
  root.dataset.theme = settings.resolvedTheme
  root.dataset.motion = settings.motion
}

const update = (next: Partial<Settings>) => {
  settings = { ...getSnapshot(), ...next }
  apply()
  for (const listener of listeners) listener()
}

const getSnapshot = (): Settings => {
  if (!settings) {
    const theme = readTheme()
    settings = {
      theme,
      resolvedTheme: resolveTheme(theme),
      motion: systemMotion(),
    }
  }
  return settings
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (listeners.size === 1) {
    // Follow the system while no explicit choice is stored
    const dark = window.matchMedia(DARK_QUERY)
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY)
    const onDark = () => {
      if (getSnapshot().theme === 'system')
        update({ resolvedTheme: resolveTheme('system') })
    }
    const onReduced = () => update({ motion: systemMotion() })
    dark.addEventListener('change', onDark)
    reduced.addEventListener('change', onReduced)
    cleanup = () => {
      dark.removeEventListener('change', onDark)
      reduced.removeEventListener('change', onReduced)
    }
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) cleanup?.()
  }
}

let cleanup: (() => void) | undefined

const useSettings = () =>
  useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SETTINGS)

/**
 * Theme preference of this browser; `system` follows the OS setting, also when it changes
 */
export const useTheme = () => {
  const { theme, resolvedTheme } = useSettings()
  const setTheme = (preference: ThemePreference) => {
    write(THEME_KEY, preference === 'system' ? null : preference)
    update({ theme: preference, resolvedTheme: resolveTheme(preference) })
  }
  return { preference: theme, resolved: resolvedTheme, setTheme }
}

/**
 * Chart.js animation: none under "reduce motion", its own otherwise
 */
export const useChartAnimation = (): false | undefined =>
  useSettings().motion === 'off' ? false : undefined
