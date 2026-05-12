import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect } from 'react'
import { Button } from '#components/ui/button'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const { isLoading, user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (isLoading) return
    void navigate({ to: user ? '/app' : '/login', replace: true })
  }, [isLoading, navigate, user])

  return (
    <main className="flex min-h-svh items-center justify-center px-5">
      <Button disabled size="lg">Redirecting...</Button>
    </main>
  )
}
