import type { Schedule } from '@shared/types'
import {
  skipToken,
  type UseMutationOptions,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { schedulesApi } from '../../lib/api/schedules'
import { queryKeys } from './keys'

export const useSchedules = (
  options?: Omit<UseQueryOptions<Schedule[]>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.schedules,
    queryFn: schedulesApi.getAll,
    ...options,
  })
}

export const useSchedule = (
  id: string | undefined,
  options?: Omit<UseQueryOptions<Schedule>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.schedule(id ?? ''),
    queryFn: id ? () => schedulesApi.getById(id) : skipToken,
    ...options,
  })
}

// ====================
// Schedules Mutations
// ====================

export const useCreateSchedule = (
  options?: UseMutationOptions<
    Schedule,
    Error,
    Omit<Schedule, 'id' | 'createdAt' | 'updatedAt' | 'lastRun' | 'nextRun'>
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: schedulesApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules })
    },
    ...options,
  })
}

export const useUpdateSchedule = (
  options?: UseMutationOptions<
    Schedule,
    Error,
    { id: string; updates: Partial<Omit<Schedule, 'id' | 'createdAt'>> }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, updates }) => schedulesApi.update(id, updates),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules })
      queryClient.invalidateQueries({
        queryKey: queryKeys.schedule(variables.id),
      })
    },
    ...options,
  })
}

export const useDeleteSchedule = (
  options?: UseMutationOptions<void, Error, string>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: schedulesApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules })
    },
    ...options,
  })
}

export const useToggleSchedule = (
  options?: UseMutationOptions<Schedule, Error, string>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: schedulesApi.toggle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules })
    },
    ...options,
  })
}

export const useRunSchedule = () => {
  return useMutation({ mutationFn: schedulesApi.run })
}

// ====================
// Disk Replacement
// ====================
