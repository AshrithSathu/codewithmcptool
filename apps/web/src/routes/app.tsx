import { Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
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
      <main className="flex min-h-[calc(100svh-73px)] items-center justify-center px-5">
        <Button disabled size="lg">Checking session...</Button>
      </main>
    )
  }

  if (!user) {
    return <RedirectToLogin />
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-5 py-8">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium">Signed in</p>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </div>
        <Button variant="outline" onClick={() => signOut()}>
          Sign out
        </Button>
      </div>
      <Outlet />
    </main>
  )
}

function RedirectToLogin() {
  const navigate = useNavigate()

  useEffect(() => {
    void navigate({ to: '/login', replace: true })
  }, [navigate])

  return (
    <main className="flex min-h-[calc(100svh-73px)] items-center justify-center px-5">
      <Button disabled size="lg">Redirecting to login...</Button>
    </main>
  )
}
