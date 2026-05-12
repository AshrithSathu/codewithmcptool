import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect } from 'react'
import { Button } from '#components/ui/button'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const { isLoaded, isSignedIn } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isLoaded) return
    void navigate({ to: isSignedIn ? '/app' : '/login', replace: true })
  }, [isLoaded, isSignedIn, navigate])

  return (
    <main className="flex min-h-svh items-center justify-center px-5">
      <Button disabled size="lg">Redirecting...</Button>
    </main>
  )
}
