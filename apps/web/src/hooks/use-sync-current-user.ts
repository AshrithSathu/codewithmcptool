import { api } from '@data-mcp/backend/api'
import { useAuth, useUser } from '@clerk/react'
import { useAction, useConvexAuth, useMutation } from 'convex/react'
import { useEffect, useRef } from 'react'

export function useSyncCurrentUser() {
  const {
    actor,
    isLoaded: isAuthLoaded,
    isSignedIn,
    orgId,
    orgRole,
    orgSlug,
  } = useAuth()
  const { isLoading: isConvexLoading, isAuthenticated } = useConvexAuth()
  const { isLoaded: isUserLoaded, user } = useUser()
  const upsertCurrent = useMutation(api.users.upsertCurrent)
  const sendWelcomeEmail = useAction(api.emails.sendWelcomeEmail)
  const lastSynced = useRef<string | null>(null)

  useEffect(() => {
    const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? ''
    const userKey = user?.id ?? (email || null)
    const syncKey = user
      ? JSON.stringify({
          userKey,
          email,
          emailVerified: user.hasVerifiedEmailAddress,
          firstName: user.firstName,
          lastName: user.lastName,
          imageUrl: user.imageUrl,
          externalId: user.externalId,
          updatedAt: toIsoString(user.updatedAt),
          orgId,
          orgRole,
          orgSlug,
          actor,
        })
      : null
    if (!isAuthLoaded || !isUserLoaded || isConvexLoading || !isSignedIn || !isAuthenticated || !user || !syncKey || lastSynced.current === syncKey) return

    const rawAuthSession = sanitizeForConvex({
      actor,
      orgId,
      orgRole,
      orgSlug,
    })

    lastSynced.current = syncKey
    void upsertCurrent({
      clerkUserId: user.id,
      email,
      emailVerified: user.hasVerifiedEmailAddress,
      firstName: user.firstName,
      lastName: user.lastName,
      imageUrl: user.imageUrl,
      externalId: user.externalId ?? null,
      clerkLastSignInAt: toIsoString(user.lastSignInAt),
      clerkOrganizationId: orgId,
      clerkOrganizationRole: orgRole,
      clerkOrganizationSlug: orgSlug,
      clerkCreatedAt: toIsoString(user.createdAt),
      clerkUpdatedAt: toIsoString(user.updatedAt),
      clerkRawUser: sanitizeForConvex(user),
      clerkRawAuthSession: rawAuthSession,
    })
      .then(() => {
        void sendWelcomeEmail({}).catch(() => {})
      })
      .catch(() => {
        lastSynced.current = null
      })
  }, [actor, isAuthLoaded, isAuthenticated, isConvexLoading, isSignedIn, isUserLoaded, orgId, orgRole, orgSlug, sendWelcomeEmail, upsertCurrent, user])
}

function sanitizeForConvex(value: unknown) {
  return JSON.parse(JSON.stringify(value)) as unknown
}

function toIsoString(date: Date | null | undefined) {
  return date?.toISOString() ?? null
}
