import { api } from '@data-mcp/backend/api'
import { useAuth } from '@workos-inc/authkit-react'
import { useMutation } from 'convex/react'
import { useEffect, useRef } from 'react'

export function useSyncCurrentUser() {
  const { user, isLoading } = useAuth()
  const upsertCurrent = useMutation(api.users.upsertCurrent)
  const lastSynced = useRef<string | null>(null)

  useEffect(() => {
    const userKey = user?.id ?? user?.email ?? null
    if (isLoading || !userKey || lastSynced.current === userKey) return

    lastSynced.current = userKey
    void upsertCurrent().catch(() => {
      lastSynced.current = null
    })
  }, [isLoading, upsertCurrent, user?.email, user?.id])
}
