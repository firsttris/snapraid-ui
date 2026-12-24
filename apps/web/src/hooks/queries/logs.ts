import type { LogFile } from '@shared/types'
import {
  skipToken,
  type UseMutationOptions,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  deleteLog,
  getLogContent,
  getLogs,
  rotateLogs,
} from '../../lib/api/logs'
import { queryKeys } from './keys'

export const useLogs = (
  options?: Omit<UseQueryOptions<LogFile[]>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.logs,
    queryFn: getLogs,
    ...options,
  })
}

export const useLogContent = (
  filename: string | undefined,
  options?: Omit<UseQueryOptions<string>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.logContent(filename ?? ''),
    queryFn: filename ? () => getLogContent(filename) : skipToken,
    ...options,
  })
}

// ====================
// Filesystem Queries
// ====================

export const useDeleteLog = (
  options?: UseMutationOptions<void, Error, string>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteLog,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logs })
    },
    ...options,
  })
}

export const useRotateLogs = (
  options?: UseMutationOptions<{ deleted: number }, Error, void>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: rotateLogs,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logs })
    },
    ...options,
  })
}
