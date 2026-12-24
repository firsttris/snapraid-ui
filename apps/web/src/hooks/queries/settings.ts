import type { MaintenanceSettings, NotificationSettings } from '@shared/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { engineApi } from '../../lib/api/engine'
import { homeAssistantApi } from '../../lib/api/home-assistant'
import { maintenanceApi } from '../../lib/api/maintenance'
import { notificationsApi } from '../../lib/api/notifications'
import { queryKeys } from './keys'

// The monitor checks the disks once a minute
const SPINDOWN_REFRESH_MS = 30_000

export const useNotificationSettings = () => {
  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: notificationsApi.get,
  })
}

export const useSaveNotificationSettings = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.save,
    onSuccess: (settings: NotificationSettings) => {
      queryClient.setQueryData(queryKeys.notifications, settings)
    },
  })
}

// ====================
// Automation: Docker pause and spindown
// ====================

export const useMaintenanceSettings = () => {
  return useQuery({
    queryKey: queryKeys.maintenance,
    queryFn: maintenanceApi.get,
  })
}

export const useSaveMaintenanceSettings = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: maintenanceApi.save,
    onSuccess: (settings: MaintenanceSettings) => {
      queryClient.setQueryData(queryKeys.maintenance, settings)
      queryClient.invalidateQueries({ queryKey: queryKeys.spindown })
    },
  })
}

// Settings and connection; the connection is read again every few seconds
export const useHomeAssistant = () => {
  return useQuery({
    queryKey: queryKeys.homeAssistant,
    queryFn: homeAssistantApi.get,
    refetchInterval: 10_000,
  })
}

export const useSaveHomeAssistant = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: homeAssistantApi.save,
    onSuccess: (state) => {
      queryClient.setQueryData(queryKeys.homeAssistant, state)
      // The connection comes up a moment after saving
      setTimeout(
        () =>
          queryClient.invalidateQueries({ queryKey: queryKeys.homeAssistant }),
        1500,
      )
    },
  })
}

export const useDockerContainers = (socketPath: string, enabled: boolean) => {
  return useQuery({
    queryKey: queryKeys.dockerContainers(socketPath),
    queryFn: () => maintenanceApi.containers(socketPath),
    enabled: enabled && socketPath.startsWith('/'),
  })
}

export const useSpindownStatus = (enabled: boolean) => {
  return useQuery({
    queryKey: queryKeys.spindown,
    queryFn: maintenanceApi.spindown,
    enabled,
    refetchInterval: SPINDOWN_REFRESH_MS,
  })
}

// ====================
// Engine: SnapRAID CLI or snapraid-daemon
// ====================

export const useEngineSettings = () => {
  return useQuery({
    queryKey: queryKeys.engine,
    queryFn: engineApi.get,
  })
}

export const useSaveEngineSettings = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: engineApi.save,
    onSuccess: (state) => {
      queryClient.setQueryData(queryKeys.engine, state)
      // Status, disks and runs now come from the other engine
      queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== queryKeys.engine[0],
      })
    },
  })
}
