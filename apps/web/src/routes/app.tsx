import { Link, Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { Button } from '#components/ui/button'
import { Separator } from '#components/ui/separator'
import { useSyncCurrentUser } from '#hooks/use-sync-current-user'

export const Route = createFileRoute('/app')({
  beforeLoad: ({ context }) => {
    if (!context.auth?.isLoading && !context.auth?.user) {
      throw redirect({ to: '/login' })
    }
  },
  component: AppLayout,
})

function AppLayout() {
  const { user, signOut } = useAuth()
  useSyncCurrentUser()

  const navLinkClass = 'rounded-lg px-3 py-2 hover:bg-muted'
  const activeProps = { className: `${navLinkClass} bg-muted text-foreground` }

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[240px_1fr]">
      <aside className="h-fit rounded-2xl border bg-card p-4">
        <div className="mb-4">
          <p className="text-sm font-medium">Workspace</p>
          <p className="truncate text-sm text-muted-foreground">{user?.email ?? 'Loading...'}</p>
        </div>
        <Separator className="my-4" />
        <nav className="grid gap-1 text-sm">
          <Link to="/app" activeOptions={{ exact: true }} activeProps={activeProps} className={navLinkClass}>
            Overview
          </Link>
          <Link to="/app/onboarding" activeProps={activeProps} className={navLinkClass}>
            Onboarding
          </Link>
          <Link to="/app/install" activeProps={activeProps} className={navLinkClass}>
            Install config
          </Link>
          <Link to="/app/team" activeProps={activeProps} className={navLinkClass}>
            Team
          </Link>
        </nav>
        <Separator className="my-4" />
        <Button className="w-full" variant="outline" onClick={() => signOut()}>
          Sign out
        </Button>
      </aside>
      <Outlet />
    </main>
  )
}
