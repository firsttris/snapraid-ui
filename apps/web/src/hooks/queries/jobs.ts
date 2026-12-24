import type { LastRuns, RunningJob, SnapRaidCommand } from '@shared/types'
import {
  skipToken,
  type UseMutationOptions,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  abortJob,
  executeCommand,
  getCurrentJob,
  getLastRuns,
  healArray,
} from '../../lib/api/snapraid'
import { queryKeys } from './keys'

export const useCurrentJob = (
  options?: Omit<UseQueryOptions<RunningJob | null>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.currentJob,
    queryFn: getCurrentJob,
    ...options,
  })
}

export const useLastRuns = (
  configPath: string | undefined,
  options?: Omit<UseQueryOptions<LastRuns>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.lastRuns(configPath ?? ''),
    queryFn: configPath ? () => getLastRuns(configPath) : skipToken,
    ...options,
  })
}

export const useExecuteCommand = (
  options?: UseMutationOptions<
    void,
    Error,
    { command: SnapRaidCommand; configPath: string; args?: string[] }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ command, configPath, args = [] }) =>
      executeCommand(command, configPath, args),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.currentJob })
    },
    ...options,
  })
}

export const useHeal = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: healArray,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.currentJob })
    },
  })
}

export const useAbortJob = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: abortJob,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.currentJob })
    },
  })
}

// ====================
// Schedules Queries
// ====================
