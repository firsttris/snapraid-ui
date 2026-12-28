import type { AppConfig, ParsedSnapRaidConfig } from '@shared/types'
import {
  skipToken,
  type UseMutationOptions,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  addConfig,
  checkConfigs,
  getBasePath,
  getConfig,
  removeConfig,
  saveConfig,
  updateConfig,
} from '../../lib/api/config'
import { browseFilesystem, readFile, writeFile } from '../../lib/api/filesystem'
import { parseSnapRaidConfig } from '../../lib/api/snapraid'
import { queryKeys } from './keys'

export const useConfig = (
  options?: Omit<UseQueryOptions<AppConfig>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.config,
    queryFn: getConfig,
    ...options,
  })
}

export const useSnapRaidConfig = (
  path: string | undefined,
  options?: Omit<UseQueryOptions<ParsedSnapRaidConfig>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.snapraidConfig(path ?? ''),
    queryFn: path ? () => parseSnapRaidConfig(path) : skipToken,
    ...options,
  })
}

export const useFilesystem = (
  path: string | undefined,
  filter: 'conf' | 'directories' = 'conf',
  options?: Omit<
    UseQueryOptions<{
      path: string
      entries: Array<{ name: string; isDirectory: boolean; path: string }>
    }>,
    'queryKey' | 'queryFn'
  >,
) => {
  return useQuery({
    queryKey: queryKeys.filesystem(path, filter),
    queryFn: () => browseFilesystem(path, filter),
    ...options,
  })
}

export const useFileContent = (
  path: string | undefined,
  options?: Omit<UseQueryOptions<string>, 'queryKey' | 'queryFn'>,
) => {
  return useQuery({
    queryKey: queryKeys.fileContent(path ?? ''),
    queryFn: path ? () => readFile(path) : skipToken,
    ...options,
  })
}

export const useBasePath = () => {
  return useQuery({
    queryKey: ['base-path'],
    queryFn: getBasePath,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export const useConfigChecks = (options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: queryKeys.configChecks,
    queryFn: checkConfigs,
    ...options,
  })
}

// ====================
// Config Mutations
// ====================

export const useUpdateConfig = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      ...changes
    }: {
      path: string
      name?: string
      enabled?: boolean
    }) => updateConfig(path, changes),
    // Show the new name or switch state right away, rolled back if the backend refuses it
    onMutate: async ({ path, ...changes }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.config })
      const previous = queryClient.getQueryData<AppConfig>(queryKeys.config)
      if (previous) {
        queryClient.setQueryData<AppConfig>(queryKeys.config, {
          ...previous,
          snapraidConfigs: previous.snapraidConfigs.map((cfg) =>
            cfg.path === path ? { ...cfg, ...changes } : cfg,
          ),
        })
      }
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous)
        queryClient.setQueryData(queryKeys.config, context.previous)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.config })
    },
  })
}

export const useSaveConfig = (
  options?: UseMutationOptions<void, Error, AppConfig>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.config })
    },
    ...options,
  })
}

export const useAddConfig = (
  options?: UseMutationOptions<
    AppConfig,
    Error,
    { name: string; path: string; enabled?: boolean }
  >,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, path, enabled = true }) =>
      addConfig(name, path, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.config })
    },
    ...options,
  })
}

export const useRemoveConfig = (
  options?: UseMutationOptions<AppConfig, Error, string>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: removeConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.config })
    },
    ...options,
  })
}

// ====================
// SnapRAID Mutations
// ====================

export const useWriteFile = (
  options?: UseMutationOptions<void, Error, { path: string; content: string }>,
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ path, content }) => writeFile(path, content),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.fileContent(variables.path),
      })
      // The visual editor reads the parsed config
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapraidConfig(variables.path),
      })
      // SnapRAID may accept or refuse the array now
      queryClient.invalidateQueries({ queryKey: queryKeys.status })
    },
    ...options,
  })
}

// ====================
// Logs Mutations
// ====================
