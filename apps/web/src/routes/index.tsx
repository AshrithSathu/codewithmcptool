import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { Button } from '#components/ui/button'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const { isLoading, user } = useAuth()

  return (
    <main className="flex min-h-svh items-center justify-center px-5">
      {isLoading ? (
        <Button disabled size="lg">Loading...</Button>
      ) : (
        <Button asChild size="lg">
          <Link to={user ? '/app' : '/login'}>{user ? 'Dashboard' : 'Login'}</Link>
        </Button>
      )}
    </main>
  )
}
