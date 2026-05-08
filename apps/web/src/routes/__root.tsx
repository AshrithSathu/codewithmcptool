import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import type { AuthKitState } from '../router'

export const Route = createRootRouteWithContext<{ auth: AuthKitState }>()({
  component: RootLayout,
})

function RootLayout() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-3 font-semibold tracking-tight">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              DM
            </span>
            <span>Data MCP</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm text-muted-foreground">
            <Link to="/app" className="hover:text-foreground">
              Dashboard
            </Link>
            <Link to="/login" className="hover:text-foreground">
              Sign in
            </Link>
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
