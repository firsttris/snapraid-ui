import type { DiskSelfTest, SelfTestType, SmartReport } from '@shared/types'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  controlSelfTests,
  getSelfTests,
  getSmart,
  getSmartHistory,
  setSmartIgnore,
} from '../../lib/api/snapraid'
import { queryKeys } from './keys'

// smartctl leaves sleeping disks alone, so loading it with the page does not spin them up
const SMART_STALE_MS = 5 * 60 * 1000

export const useSmart = (configPath: string | undefined) => {
  return useQuery<SmartReport>({
    queryKey: queryKeys.smart(configPath ?? ''),
    queryFn: configPath ? () => getSmart(configPath) : skipToken,
    staleTime: SMART_STALE_MS,
  })
}

// A running self-test is followed every 15 seconds, otherwise the status is read on demand
export const useSelfTests = (configPath: string | undefined) =>
  useQuery<DiskSelfTest[]>({
    queryKey: queryKeys.selfTests(configPath ?? ''),
    queryFn: configPath ? () => getSelfTests(configPath) : skipToken,
    staleTime: SMART_STALE_MS,
    refetchInterval: (query) =>
      query.state.data?.some((test) => test.running) ? 15_000 : false,
  })

export const useControlSelfTests = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      disks,
      action,
    }: {
      configPath: string
      disks: string[]
      action: SelfTestType | 'abort'
    }) => controlSelfTests(configPath, disks, action),
    onSettled: (_data, _error, { configPath }) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.selfTests(configPath),
      }),
  })
}

// Each SMART read adds to the history, so it follows the time of the read
export const useSmartHistory = (
  configPath: string | undefined,
  readAt: string | undefined,
) => {
  return useQuery({
    queryKey: queryKeys.smartHistory(configPath ?? '', readAt ?? ''),
    queryFn:
      configPath && readAt ? () => getSmartHistory(configPath) : skipToken,
  })
}

// ====================
// Logs Queries
// ====================

export const useSetSmartIgnore = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      disk,
      attribute,
      ignore,
    }: {
      configPath: string
      disk: string
      attribute: string
      ignore: boolean
    }) => setSmartIgnore(configPath, disk, attribute, ignore),
    // SnapRAID applies it on the next SMART read
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
      queryClient.invalidateQueries({
        queryKey: queryKeys.smart(variables.configPath),
      })
    },
  })
}
