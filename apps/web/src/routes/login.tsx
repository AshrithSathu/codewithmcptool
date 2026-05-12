import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth, useClerk } from '@clerk/react'
import { useEffect, useRef } from 'react'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const { isLoaded, isSignedIn } = useAuth()
  const { redirectToSignIn } = useClerk()
  const navigate = useNavigate()
  const hasStartedRedirect = useRef(false)

  useEffect(() => {
    if (!isLoaded) return

    if (isSignedIn) {
      void navigate({ to: '/app', replace: true })
      return
    }

    if (hasStartedRedirect.current) return
    hasStartedRedirect.current = true
    void redirectToSignIn({ signInFallbackRedirectUrl: '/app' })
  }, [isLoaded, isSignedIn, navigate, redirectToSignIn])

  return (
    <main className="min-h-svh bg-[#0b0b0c]" aria-busy="true">
      <span className="sr-only">Redirecting to login...</span>
    </main>
  )
}
