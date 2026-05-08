import { Link, Outlet, createRootRouteWithContext, useRouterState } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import type { AuthKitState } from '../router'

export const Route = createRootRouteWithContext<{ auth: AuthKitState }>()({
  component: RootLayout,
})

function RootLayout() {
  const { isLoading, user } = useAuth()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const isLandingPage = pathname === '/'

  return (
    <div className="min-h-svh bg-background text-foreground">
      {!isLandingPage ? (
        <header className="border-b border-border/70 bg-background/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link to="/" className="flex items-center gap-3 font-semibold tracking-tight">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                DM
              </span>
              <span>Data MCP</span>
            </Link>
            <nav className="flex min-w-16 justify-end text-sm text-muted-foreground">
              {!isLoading ? (
                <Link to={user ? '/app' : '/login'} className="hover:text-foreground">
                  {user ? 'Dashboard' : 'Sign in'}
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
