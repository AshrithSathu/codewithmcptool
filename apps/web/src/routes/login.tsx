import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect, useRef } from 'react'
import { Button } from '#components/ui/button'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const { isLoading, signIn, user } = useAuth()
  const navigate = useNavigate()
  const hasStartedRedirect = useRef(false)

  useEffect(() => {
    if (isLoading) return

    if (user) {
      void navigate({ to: '/app', replace: true })
      return
    }

    if (hasStartedRedirect.current) return
    hasStartedRedirect.current = true
    void signIn()
  }, [isLoading, navigate, signIn, user])

  return (
    <main className="flex min-h-svh items-center justify-center px-5">
      <Button disabled size="lg">Redirecting to login...</Button>
    </main>
  )
}
