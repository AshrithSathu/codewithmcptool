import { api } from '@data-mcp/backend/api'
import { useAuth } from '@workos-inc/authkit-react'
import { useAction, useMutation } from 'convex/react'
import { useEffect, useRef } from 'react'

export function useSyncCurrentUser() {
  const {
    authenticationMethod,
    featureFlags,
    impersonator,
    isLoading,
    organizationId,
    permissions,
    role,
    roles,
    user,
  } = useAuth()
  const upsertCurrent = useMutation(api.users.upsertCurrent)
  const refreshCurrentFromWorkos = useAction(api.users.refreshCurrentFromWorkos)
  const sendWelcomeEmail = useAction(api.emails.sendWelcomeEmail)
  const lastSynced = useRef<string | null>(null)

  useEffect(() => {
    const userKey = user?.id ?? user?.email ?? null
    const syncKey = user
      ? JSON.stringify({
          userKey,
          updatedAt: user.updatedAt,
          organizationId,
          role,
          roles,
          permissions,
          featureFlags,
          impersonator,
          authenticationMethod,
        })
      : null
    if (isLoading || !user || !syncKey || lastSynced.current === syncKey) return

    const rawAuthSession = sanitizeForConvex({
      user,
      organizationId,
      role,
      roles,
      permissions,
      featureFlags,
      impersonator,
      authenticationMethod,
    })

    lastSynced.current = syncKey
    void upsertCurrent({
      workosUserId: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      firstName: user.firstName,
      lastName: user.lastName,
      profilePictureUrl: user.profilePictureUrl,
      externalId: user.externalId ?? null,
      workosLastSignInAt: user.lastSignInAt,
      workosOrganizationId: organizationId,
      workosRole: role,
      workosRoles: roles,
      workosPermissions: permissions,
      workosFeatureFlags: featureFlags,
      workosImpersonator: impersonator,
      workosAuthenticationMethod: authenticationMethod,
      workosCreatedAt: user.createdAt,
      workosUpdatedAt: user.updatedAt,
      workosRawUser: sanitizeForConvex(user),
      workosRawAuthSession: rawAuthSession,
    })
      .then(() => {
        void refreshCurrentFromWorkos()
        void sendWelcomeEmail({}).catch(() => {})
      })
      .catch(() => {
        lastSynced.current = null
      })
  }, [authenticationMethod, featureFlags, impersonator, isLoading, organizationId, permissions, refreshCurrentFromWorkos, role, roles, sendWelcomeEmail, upsertCurrent, user])
}

function sanitizeForConvex(value: unknown) {
  return JSON.parse(JSON.stringify(value)) as unknown
}
