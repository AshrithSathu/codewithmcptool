import { createFileRoute } from '@tanstack/react-router'
import { MailPlus, Users } from 'lucide-react'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'

export const Route = createFileRoute('/app/team')({
  component: TeamPage,
})

function TeamPage() {
  return (
    <section className="grid max-w-3xl gap-6">
      <div>
        <p className="text-sm text-muted-foreground">WorkOS organization</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Invite your team</h1>
        <p className="mt-3 text-muted-foreground">
          This page will call a Convex action that sends WorkOS organization invitations with
          role slugs. The UI is ready for that mutation in the next backend step.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailPlus className="size-5" /> Send invitation
          </CardTitle>
          <CardDescription>
            Invitees join the same WorkOS organization and inherit access to this platform.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="teammate@company.com" />
          </div>
          <Button className="w-fit" disabled>
            <Users className="size-4" /> Connect WorkOS invite action next
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
