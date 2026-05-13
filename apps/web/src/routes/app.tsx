import { Link, Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth, useUser } from '@clerk/react'
import { useConvexAuth } from 'convex/react'
import { LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '#components/ui/button'
import { useSyncCurrentUser } from '#hooks/use-sync-current-user'

export const Route = createFileRoute('/app')({
  component: AppLayout,
})

function AppLayout() {
  const { isLoaded, isSignedIn, signOut } = useAuth()
  const { isLoading: isConvexLoading, isAuthenticated } = useConvexAuth()
  const { user } = useUser()
  const authHandoffKey = isLoaded && isSignedIn && !isAuthenticated ? (user?.id ?? 'signed-in') : null
  const [expiredAuthHandoffKey, setExpiredAuthHandoffKey] = useState<string | null>(null)
  const shouldRecoverSession = authHandoffKey !== null && expiredAuthHandoffKey === authHandoffKey
  useSyncCurrentUser()

  useEffect(() => {
    if (!authHandoffKey) return

    const timeout = window.setTimeout(() => {
      setExpiredAuthHandoffKey(authHandoffKey)
    }, 5000)

    return () => window.clearTimeout(timeout)
  }, [authHandoffKey])

  useEffect(() => {
    if (!shouldRecoverSession) return

    const sessionStorageKey = `comie:auth-recovery:${authHandoffKey}`
    if (window.sessionStorage.getItem(sessionStorageKey) === '1') return

    window.sessionStorage.setItem(sessionStorageKey, '1')
    window.location.reload()
  }, [authHandoffKey, shouldRecoverSession])

  if (!isLoaded || (isSignedIn && (isConvexLoading || !isAuthenticated))) {
    return (
      <main className="flex min-h-svh items-center justify-center px-5">
        <p className="text-sm text-muted-foreground">Checking session…</p>
      </main>
    )
  }

  if (!isSignedIn || !user) {
    return <RedirectToLogin />
  }

  const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? ''

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/app" className="grid gap-0.5 leading-tight">
            <span className="font-instrument text-lg text-foreground">Comie.dev</span>
            <span className="text-[11px] text-muted-foreground">
              Give your AI full production access!
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">{email}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Sign out"
              onClick={() => void signOut({ redirectUrl: '/login' })}
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  )
}

function RedirectToLogin() {
  const navigate = useNavigate()

  useEffect(() => {
    void navigate({ to: '/login', replace: true })
  }, [navigate])

  return (
    <main className="flex min-h-svh items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">Redirecting to login…</p>
    </main>
  )
}
