import type { PasskeyInfo } from '@shared/types'
import {
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
  startRegistration,
  WebAuthnError,
} from '@simplewebauthn/browser'
import { type LoginResult, loginResult, post } from './auth'
import { API_BASE, apiFetch } from './constants'
import { apiError } from './errors'

/**
 * Whether passkeys can work on this page: WebAuthn needs a secure context
 * (HTTPS or localhost) and a host name, not an IP address. The backend checks
 * the same.
 */
export const passkeysSupported = (): boolean => {
  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    !window.PublicKeyCredential
  )
    return false
  const host = window.location.hostname
  return (
    !/^\d{1,3}(\.\d{1,3}){3}$/.test(host) &&
    !host.includes(':') &&
    !host.startsWith('[')
  )
}

/**
 * True when the user closed the browser's passkey dialog or it timed out
 */
export const passkeyCancelled = (error: unknown): boolean => {
  const cause =
    error instanceof WebAuthnError
      ? ((error.cause as Error | undefined) ?? error)
      : (error as Error | undefined)
  return cause?.name === 'NotAllowedError' || cause?.name === 'AbortError'
}

/**
 * Log in with a passkey the browser offers for this host
 */
export const loginWithPasskey = async (): Promise<LoginResult> => {
  const optionsJSON = await post<PublicKeyCredentialRequestOptionsJSON>(
    '/passkey/options',
    {},
  )
  const response = await startAuthentication({ optionsJSON })
  return loginResult(
    await apiFetch(`${API_BASE}/auth/passkey/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response }),
    }),
  )
}

export const listPasskeys = async (): Promise<PasskeyInfo[]> => {
  const response = await apiFetch(`${API_BASE}/auth/passkeys`)
  if (!response.ok) throw await apiError(response)
  return (await response.json()).passkeys
}

/**
 * Make a passkey for this host; asks for the password once more
 */
export const createPasskey = async (
  name: string,
  password: string,
): Promise<void> => {
  const optionsJSON = await post<PublicKeyCredentialCreationOptionsJSON>(
    '/passkeys/options',
    { password },
  )
  const response = await startRegistration({ optionsJSON })
  await post('/passkeys', { response, name })
}

export const renamePasskey = async (
  id: string,
  name: string,
): Promise<void> => {
  const response = await apiFetch(
    `${API_BASE}/auth/passkeys/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    },
  )
  if (!response.ok) throw await apiError(response)
}

export const deletePasskey = async (id: string): Promise<void> => {
  const response = await apiFetch(
    `${API_BASE}/auth/passkeys/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
  if (!response.ok) throw await apiError(response)
}
