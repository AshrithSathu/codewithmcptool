import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect } from 'react'
import { Button } from '#components/ui/button'

export const Route = createFileRoute('/callback')({
  component: CallbackPage,
})

function CallbackPage() {
  const { isLoading, signIn, user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isLoading && user) {
      void navigate({ to: '/app', replace: true })
    }
  }, [isLoading, navigate, user])

  return (
    <main className="flex min-h-[calc(100svh-73px)] items-center justify-center px-5">
      {isLoading || user ? (
        <Button disabled size="lg">Finishing sign in...</Button>
      ) : (
        <Button size="lg" onClick={() => signIn()}>Retry login</Button>
      )}
    </main>
  )
}
