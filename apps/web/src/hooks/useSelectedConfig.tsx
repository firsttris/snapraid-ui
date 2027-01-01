import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { belongsTo, findConfigByFile } from '../lib/config-match'
import { useConfig } from './queries'

const STORAGE_KEY = 'snapraid-ui:selected-config'

interface SelectedConfigContextValue {
  selectedConfig: string
  setSelectedConfig: (path: string) => void
  // Select the config whose file matches a path the backend reports (it resolves paths)
  selectConfigByFile: (path: string) => void
  // Whether such a path means the selected config
  isSelected: (path: string) => boolean
}

const SelectedConfigContext = createContext<SelectedConfigContextValue | null>(
  null,
)

const readStored = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

const writeStored = (path: string) => {
  try {
    localStorage.setItem(STORAGE_KEY, path)
  } catch {
    // Storage unavailable (private mode, blocked site data), selection just isn't remembered
  }
}

export const SelectedConfigProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const { data: config } = useConfig()
  const [selectedConfig, setSelected] = useState('')

  const enabledConfigs = useMemo(
    () => config?.snapraidConfigs.filter((c) => c.enabled) ?? [],
    [config],
  )

  // Restore the remembered config, or fall back to the first enabled one.
  // Functional update: a config selected for a running job in the same render wins.
  useEffect(() => {
    if (!config) return
    setSelected((prev) => {
      if (prev && enabledConfigs.some((c) => c.path === prev)) return prev
      const stored = readStored()
      const next =
        enabledConfigs.find((c) => c.path === stored) ?? enabledConfigs[0]
      return next?.path ?? ''
    })
  }, [config, enabledConfigs])

  const setSelectedConfig = useCallback((path: string) => {
    setSelected(path)
    if (path) writeStored(path)
  }, [])

  const selectConfigByFile = useCallback(
    (path: string) => {
      // Among all: a hidden array must not be taken for a listed one
      const match = findConfigByFile(config?.snapraidConfigs ?? [], path)
      if (match?.enabled) setSelected(match.path)
    },
    [config],
  )

  const isSelected = useCallback(
    (path: string) =>
      belongsTo(config?.snapraidConfigs ?? [], path, selectedConfig),
    [config, selectedConfig],
  )

  const value = useMemo(
    () => ({
      selectedConfig,
      setSelectedConfig,
      selectConfigByFile,
      isSelected,
    }),
    [selectedConfig, setSelectedConfig, selectConfigByFile, isSelected],
  )

  return (
    <SelectedConfigContext.Provider value={value}>
      {children}
    </SelectedConfigContext.Provider>
  )
}

export const useSelectedConfig = (): SelectedConfigContextValue => {
  const context = useContext(SelectedConfigContext)
  if (!context)
    throw new Error(
      'useSelectedConfig must be used within SelectedConfigProvider',
    )
  return context
}
