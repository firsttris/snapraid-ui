import type { AuthSession } from '@shared/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSession, logout } from '../../lib/api/auth'
import { queryKeys } from './keys'

export const useSession = () => {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: getSession,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export const useLogout = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logout,
    onSuccess: (session) => {
      queryClient.setQueryData<AuthSession>(queryKeys.session, session)
      // Drop everything cached for the logged-in user, including the persisted status.
      // The session query stays, removing it would detach the observer of the AuthGate
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== queryKeys.session[0],
      })
    },
  })
}

// ====================
// Config Queries
// ====================
