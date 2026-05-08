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
        <p className="text-sm text-muted-foreground">SaaS setup</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Launch checklist</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          This shell is wired for WorkOS teams, Convex metadata, and local-only integration
          secrets. Next steps will connect the UI to real Convex mutations and MCP token
          generation.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Workspace metadata</CardTitle>
          <CardDescription>
            Convex stores only product metadata: users, org membership, onboarding state, and MCP token hashes.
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
            title: 'Auth ready',
            description: 'WorkOS AuthKit wraps the app and can pass JWTs into Convex.',
          },
          {
            icon: CheckCircle2,
            title: 'Integration picker',
            description: 'Users select integrations without typing secrets into the SaaS.',
          },
          {
            icon: Copy,
            title: 'Config generator',
            description: 'Install JSON is assembled with local placeholder headers.',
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
            Finish onboarding, generate the config, then invite teammates into the WorkOS org.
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
