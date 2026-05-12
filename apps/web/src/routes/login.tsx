import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect, useRef } from 'react'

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
    <main className="min-h-svh bg-[#0b0b0c]" aria-busy="true">
      <span className="sr-only">Redirecting to WorkOS login...</span>
    </main>
  )
}
