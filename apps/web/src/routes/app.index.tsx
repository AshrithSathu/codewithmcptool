import { Link, createFileRoute } from '@tanstack/react-router'
import { CheckCircle2, Copy, ShieldCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import { useCurrentOrg } from '#hooks/use-current-org'

export const Route = createFileRoute('/app/')({
  component: DashboardPage,
})

function DashboardPage() {
  const { currentOrg, currentUser, createOrg, isLoading, orgs } = useCurrentOrg()
  const [orgName, setOrgName] = useState('My workspace')
  const [isCreating, setIsCreating] = useState(false)

  async function handleCreateOrg() {
    const name = orgName.trim()
    if (!name) return

    setIsCreating(true)
    try {
      await createOrg({ name })
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <section className="grid gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Workspace setup</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Get connected</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Create a workspace, choose the tools your team wants to use, and generate a secure
          install config for your AI assistant.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Workspace</CardTitle>
          <CardDescription>
            We keep setup progress and token references here. Private API keys stay on your machine.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div className="grid gap-2">
            <Label htmlFor="org-name">Current workspace</Label>
            {currentOrg ? (
              <div className="rounded-xl border bg-muted/40 px-4 py-3">
                <p className="font-medium">{currentOrg.name}</p>
                <p className="text-sm text-muted-foreground">
                  {orgs?.length ?? 0} workspace memberships linked to {currentUser?.email ?? 'this user'}.
                </p>
              </div>
            ) : (
              <Input
                id="org-name"
                value={orgName}
                onChange={(event) => setOrgName(event.target.value)}
                placeholder="Workspace name"
              />
            )}
          </div>
          {!currentOrg ? (
            <Button disabled={isLoading || isCreating || !orgName.trim()} onClick={handleCreateOrg}>
              {isCreating ? 'Creating...' : 'Create workspace'}
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'Account access',
            description: 'Sign in securely and invite the teammates who need this setup.',
          },
          {
            icon: CheckCircle2,
            title: 'Choose tools',
            description: 'Select the data sources your assistant should be able to query.',
          },
          {
            icon: Copy,
            title: 'Copy config',
            description: 'Paste the generated setup into your AI client and add keys locally.',
          },
        ].map((item) => (
          <Card key={item.title}>
            <CardHeader>
              <item.icon className="size-5 text-muted-foreground" />
              <CardTitle>{item.title}</CardTitle>
              <CardDescription>{item.description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Recommended path</CardTitle>
          <CardDescription>
            Choose integrations, generate your install config, then invite teammates.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/app/onboarding">Choose integrations</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/app/install">View install config</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/app/team">
              <Users className="size-4" /> Invite team
            </Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
