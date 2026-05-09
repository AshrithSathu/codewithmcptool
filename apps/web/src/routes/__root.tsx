import { Link, Outlet, createRootRouteWithContext, useRouterState } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'

export const Route = createRootRouteWithContext()({
  component: RootLayout,
})

function RootLayout() {
  const { isLoading, user } = useAuth()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const hideHeader = pathname === '/' || pathname === '/login' || pathname === '/callback'
  const hideHeaderCta = pathname.startsWith('/app')
  const isAppRoute = pathname.startsWith('/app')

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
