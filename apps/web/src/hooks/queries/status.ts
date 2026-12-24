import type {
  DataDiskUsage,
  ParityLevelUsage,
  ProbeReport,
  SnapRaidStatus,
} from '@shared/types'
import {
  skipToken,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  getDataDiskUsage,
  getParityUsage,
  getStatus,
  getUsageHistory,
  probe,
  setDiskPower,
} from '../../lib/api/snapraid'
import { queryKeys } from './keys'

// Status survives page reloads (see __root.tsx), so the dashboard has data while a job holds SnapRAID's lock
export const STATUS_CACHE_MAX_AGE = 1000 * 60 * 60 * 24

export const useStatus = (
  configPath?: string,
  options?: Omit<
    UseQueryOptions<{
      status: SnapRaidStatus
      timestamp: string
      exitCode: number | null
    }>,
    'queryKey' | 'queryFn'
  >,
) => {
  return useQuery({
    queryKey: [...queryKeys.status, configPath],
    queryFn: () => getStatus(configPath),
    gcTime: STATUS_CACHE_MAX_AGE,
    ...options,
  })
}

export const useParityUsage = (
  configPath: string | undefined,
  options?: Omit<UseQueryOptions<ParityLevelUsage[]>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.parityUsage(configPath ?? ''),
    queryFn: configPath ? () => getParityUsage(configPath) : skipToken,
    ...options,
  })
}

export const useDataDiskUsage = (
  configPath: string | undefined,
  options?: Omit<UseQueryOptions<DataDiskUsage[]>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.dataDiskUsage(configPath ?? ''),
    queryFn: configPath ? () => getDataDiskUsage(configPath) : skipToken,
    ...options,
  })
}

// Each status read adds to the history, so it follows the time of the read
export const useUsageHistory = (
  configPath: string | undefined,
  readAt: string | undefined,
) => {
  return useQuery({
    queryKey: queryKeys.usageHistory(configPath ?? '', readAt ?? ''),
    queryFn:
      configPath && readAt ? () => getUsageHistory(configPath) : skipToken,
  })
}

// Probe reads the power state without waking disks in standby
export const useProbe = (
  configPath: string | undefined,
  options?: Omit<UseQueryOptions<ProbeReport>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.probe(configPath ?? ''),
    queryFn: configPath ? () => probe(configPath) : skipToken,
    ...options,
  })
}

// The power state shows the result once the probe is read again
export const useDiskPower = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      action,
      disks,
    }: {
      configPath: string
      action: 'up' | 'down'
      disks?: string[]
    }) => setDiskPower(configPath, action, disks),
    onSettled: (_data, _error, { configPath }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.probe(configPath) })
    },
  })
}
