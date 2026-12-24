import type { ConfigVersion } from '@shared/types'
import { API_BASE, apiFetch } from './constants'
import { apiError } from './errors'

/**
 * Browse filesystem for .conf files
 */
export const browseFilesystem = async (
  path?: string,
  filter: 'conf' | 'directories' = 'conf',
): Promise<{
  path: string
  entries: Array<{ name: string; isDirectory: boolean; path: string }>
}> => {
  const url = `${API_BASE}/filesystem/browse?filter=${filter}${path ? `&path=${encodeURIComponent(path)}` : ''}`
  const response = await apiFetch(url)
  if (!response.ok) throw await apiError(response)
  return response.json()
}

/**
 * Read file content
 */
export const readFile = async (path: string): Promise<string> => {
  const response = await apiFetch(
    `${API_BASE}/filesystem/read?path=${encodeURIComponent(path)}`,
  )
  if (!response.ok) throw await apiError(response)
  const result = await response.json()
  return result.content
}

/**
 * Write file content
 */
export const writeFile = async (
  path: string,
  content: string,
): Promise<void> => {
  const response = await apiFetch(`${API_BASE}/filesystem/write`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, content }),
  })
  if (!response.ok) throw await apiError(response)
}

/**
 * Earlier versions of a SnapRAID config, newest first
 */
export const getConfigVersions = async (
  path: string,
): Promise<ConfigVersion[]> => {
  const response = await apiFetch(
    `${API_BASE}/filesystem/versions?path=${encodeURIComponent(path)}`,
  )
  if (!response.ok) throw await apiError(response)
  return response.json()
}
