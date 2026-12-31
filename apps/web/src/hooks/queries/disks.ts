import type {
  DiskReplacement,
  ParsedSnapRaidConfig,
  ReplacementStep,
} from '@shared/types'
import {
  skipToken,
  type UseMutationOptions,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  addContentFile,
  addDataDisk,
  addExclude,
  addParityDisk,
  clearDiskReplacement,
  getDiskReplacement,
  removeContentFile,
  removeDataDisk,
  removeExclude,
  removeParityDisk,
  runDiskReplacementStep,
  setConfigOption,
  setPool,
  startDiskReplacement,
} from '../../lib/api/snapraid'
import { queryKeys } from './keys'

// Every step runs as a regular job, the dashboard picks it up
const useInvalidateReplacement = () => {
  const queryClient = useQueryClient()
  return (configPath: string) => {
    queryClient.invalidateQueries({
      queryKey: queryKeys.diskReplacement(configPath),
    })
    queryClient.invalidateQueries({
      queryKey: queryKeys.snapraidConfig(configPath),
    })
    queryClient.invalidateQueries({ queryKey: queryKeys.currentJob })
  }
}

export const useAddDataDisk = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; diskName: string; diskPath: string }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, diskName, diskPath }) =>
      addDataDisk(configPath, diskName, diskPath),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useAddParityDisk = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; parityPath: string }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, parityPath }) =>
      addParityDisk(configPath, parityPath),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useRemoveParityDisk = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; level: number }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, level }) => removeParityDisk(configPath, level),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useRemoveDataDisk = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; diskName: string }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, diskName }) =>
      removeDataDisk(configPath, diskName),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
      // The sync -E runs as a regular job, so the dashboard picks it up
      queryClient.invalidateQueries({ queryKey: queryKeys.currentJob })
    },
    ...options,
  })
}

export const useAddExclude = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; pattern: string }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, pattern }) => addExclude(configPath, pattern),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useRemoveExclude = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; pattern: string }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, pattern }) => removeExclude(configPath, pattern),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useSetPool = (
  options?: UseMutationOptions<
    ParsedSnapRaidConfig,
    Error,
    { configPath: string; poolPath: string | undefined }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ configPath, poolPath }) => setPool(configPath, poolPath),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
    ...options,
  })
}

export const useAddContentFile = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      contentPath,
    }: {
      configPath: string
      contentPath: string
    }) => addContentFile(configPath, contentPath),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
  })
}

export const useRemoveContentFile = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      contentPath,
    }: {
      configPath: string
      contentPath: string
    }) => removeContentFile(configPath, contentPath),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
  })
}

export const useSetConfigOption = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configPath,
      option,
      value,
    }: {
      configPath: string
      option: 'autosave' | 'blocksize'
      value: number | null
    }) => setConfigOption(configPath, option, value),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.configPath),
      })
    },
  })
}

export const useDiskReplacement = (
  configPath: string | undefined,
  options?: Omit<
    UseQueryOptions<DiskReplacement | null>,
    'queryKey' | 'queryFn'
  >,
) => {
  return useQuery({
    queryKey: queryKeys.diskReplacement(configPath ?? ''),
    queryFn: configPath ? () => getDiskReplacement(configPath) : skipToken,
    ...options,
  })
}

export const useStartDiskReplacement = () => {
  const invalidate = useInvalidateReplacement()
  return useMutation({
    mutationFn: ({
      configPath,
      diskName,
      newPath,
    }: {
      configPath: string
      diskName: string
      newPath: string
    }) => startDiskReplacement(configPath, diskName, newPath),
    onSuccess: (_, { configPath }) => invalidate(configPath),
  })
}

export const useRunDiskReplacementStep = () => {
  const invalidate = useInvalidateReplacement()
  return useMutation({
    mutationFn: ({
      configPath,
      step,
      confirmed,
    }: {
      configPath: string
      step: ReplacementStep
      confirmed?: boolean
    }) => runDiskReplacementStep(configPath, step, confirmed),
    onSuccess: (_, { configPath }) => invalidate(configPath),
  })
}

export const useClearDiskReplacement = () => {
  const invalidate = useInvalidateReplacement()
  return useMutation({
    mutationFn: clearDiskReplacement,
    onSuccess: (_, configPath) => invalidate(configPath),
  })
}

// ====================
// Notifications
// ====================
