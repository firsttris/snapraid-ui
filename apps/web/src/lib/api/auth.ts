import type { AuthSession } from '@shared/types'
import { API_BASE, apiFetch } from './constants'
import { apiError } from './errors'

export type LoginResult =
  | { ok: true; session: AuthSession }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'locked'; retryAfter: number }

/**
 * Get the current login state
 */
export const getSession = async (): Promise<AuthSession> => {
  const response = await apiFetch(`${API_BASE}/auth/session`)
  if (!response.ok) throw await apiError(response)
  return response.json()
}

// What a login request answered: the session, wrong credentials or the lockout
export const loginResult = async (response: Response): Promise<LoginResult> => {
  if (response.ok) return { ok: true, session: await response.json() }
  if (response.status === 401) return { ok: false, reason: 'invalid' }
  if (response.status === 429) {
    const body = await response.json().catch(() => ({}))
    return {
      ok: false,
      reason: 'locked',
      retryAfter: Number(body.retryAfter) || 60,
    }
  }
  throw await apiError(response)
}

/**
 * Log in, the backend sets the session cookie
 */
export const login = async (
  username: string,
  password: string,
): Promise<LoginResult> =>
  loginResult(
    await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  )

/**
 * Log out, the backend clears the session cookie
 */
export const logout = async (): Promise<AuthSession> => {
  const response = await apiFetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
  })
  if (!response.ok) throw await apiError(response)
  return response.json()
}

export const post = async <T>(path: string, body: unknown): Promise<T> => {
  const response = await apiFetch(`${API_BASE}/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw await apiError(response)
  return response.json()
}

/**
 * A new password after the current one; the backend ends the other sessions
 */
export const changePassword = async (
  current: string,
  next: string,
): Promise<void> => {
  await post('/password', { current, next })
}
