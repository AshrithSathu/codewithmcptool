import { Link, Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect } from 'react'
import { Button } from '#components/ui/button'
import { useSyncCurrentUser } from '#hooks/use-sync-current-user'

export const Route = createFileRoute('/app')({
  component: AppLayout,
})

function AppLayout() {
  const { isLoading, signOut, user } = useAuth()
  useSyncCurrentUser()

  if (isLoading) {
    return (
      <main className="flex min-h-svh items-center justify-center px-5">
        <p className="text-sm text-muted-foreground">Checking session…</p>
      </main>
    )
  }

  if (!user) {
    return <RedirectToLogin />
  }

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/app" className="flex items-center gap-2.5 font-medium tracking-tight">
            <span className="flex size-7 items-center justify-center rounded-md border border-border/70 bg-card text-[11px] font-semibold">
              C
            </span>
            <span className="text-sm">Comie</span>
            <span className="ml-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Setup
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/app/billing">Billing</Link>
            </Button>
            <span className="hidden text-xs text-muted-foreground sm:inline">{user.email}</span>
            <Button variant="ghost" size="sm" onClick={() => signOut()}>
              Sign out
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
