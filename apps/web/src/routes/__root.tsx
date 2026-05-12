import { Link, Outlet, createRootRouteWithContext, useRouterState } from '@tanstack/react-router'
import { useAuth, useUser } from '@clerk/react'
import { usePostHog } from '@posthog/react'
import { useEffect, useRef } from 'react'
import { getAnalyticsPageUrl, isPostHogEnabled, sanitizeAnalyticsProperties } from '#lib/analytics'

export const Route = createRootRouteWithContext()({
  component: RootLayout,
})

function RootLayout() {
  const {
    actor,
    isLoaded: isAuthLoaded,
    isSignedIn,
    orgId,
    orgRole,
    orgSlug,
  } = useAuth()
  const { isLoaded: isUserLoaded, user } = useUser()
  const posthog = usePostHog()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const lastPageviewPath = useRef<string | null>(null)
  const identifiedUserId = useRef<string | null>(null)
  const identifiedUserKey = useRef<string | null>(null)
  const isLoading = !isAuthLoaded || !isUserLoaded
  const isAuthenticated = Boolean(isSignedIn && user)
  const hideHeader = pathname === '/' || pathname === '/login'
  const hideHeaderCta = pathname.startsWith('/app')
  const isAppRoute = pathname.startsWith('/app')

  useEffect(() => {
    if (!isPostHogEnabled() || isLoading) return
    if (lastPageviewPath.current === pathname) return

    lastPageviewPath.current = pathname
    posthog.capture('$pageview', sanitizeAnalyticsProperties({
      $current_url: getAnalyticsPageUrl(pathname),
      authenticated: isAuthenticated,
      pathname,
    }))
  }, [isAuthenticated, isLoading, pathname, posthog])

  useEffect(() => {
    if (!isPostHogEnabled() || isLoading) return

    if (!user) {
      if (identifiedUserId.current) {
        posthog.reset()
        identifiedUserId.current = null
        identifiedUserKey.current = null
      }
      return
    }

    if (identifiedUserId.current && identifiedUserId.current !== user.id) {
      posthog.reset()
      identifiedUserKey.current = null
    }

    const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? undefined
    const fallbackName = [user.firstName, user.lastName].filter(Boolean).join(' ') || undefined
    const name = user.fullName ?? fallbackName
    const userProperties = sanitizeAnalyticsProperties({
      clerk_created_at: user.createdAt?.toISOString(),
      clerk_last_sign_in_at: user.lastSignInAt?.toISOString(),
      clerk_updated_at: user.updatedAt?.toISOString(),
      clerk_user_id: user.id,
      email,
      email_verified: user.hasVerifiedEmailAddress,
      first_name: user.firstName,
      has_actor: Boolean(actor),
      last_name: user.lastName,
      name,
      organization_id: orgId,
      organization_slug: orgSlug,
      role: orgRole,
    })
    const nextIdentifiedUserKey = JSON.stringify({ userId: user.id, userProperties })
    if (identifiedUserKey.current === nextIdentifiedUserKey) return

    posthog.identify(user.id, userProperties)

    if (orgId) {
      posthog.group('workspace', orgId, sanitizeAnalyticsProperties({
        organization_id: orgId,
        organization_slug: orgSlug,
        role: orgRole,
      }))
    }

    identifiedUserId.current = user.id
    identifiedUserKey.current = nextIdentifiedUserKey
  }, [actor, isLoading, orgId, orgRole, orgSlug, posthog, user])

  return (
    <div className={`${isAppRoute ? 'dark' : ''} min-h-svh bg-background text-foreground`}>
      {!hideHeader && !isAppRoute ? (
        <header className="border-b border-border/70 bg-background/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link to="/" className="flex items-center gap-3 font-semibold tracking-tight">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                C
              </span>
              <span>Comie</span>
            </Link>
            <nav className="flex min-w-16 justify-end text-sm text-muted-foreground">
              {!isLoading && !hideHeaderCta ? (
                <Link to={isAuthenticated ? '/app' : '/login'} className="hover:text-foreground">
                  {isAuthenticated ? 'Dashboard' : 'Sign in'}
                </Link>
              ) : null}
            </nav>
          </div>
        </header>
      ) : null}
      <Outlet />
    </div>
  )
}
