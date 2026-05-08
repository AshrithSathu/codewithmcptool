import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const { user, signIn, signUp, signOut, isLoading } = useAuth()

  return (
    <main className="mx-auto flex min-h-[calc(100svh-73px)] max-w-md items-center px-5 py-10">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Sign in to Data MCP</CardTitle>
          <CardDescription>
            Use WorkOS AuthKit to create or join your organization.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {user ? (
            <>
              <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
              <Button asChild>
                <a href="/app">Continue to dashboard</a>
              </Button>
              <Button variant="outline" onClick={() => signOut()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button disabled={isLoading} onClick={() => signIn()}>
                Sign in
              </Button>
              <Button disabled={isLoading} variant="outline" onClick={() => signUp()}>
                Create account
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
