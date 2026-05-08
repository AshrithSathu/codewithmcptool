import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { api } from '@data-mcp/backend/api'
import { integrationCatalog, type IntegrationId } from '@data-mcp/shared'
import { Check } from 'lucide-react'
import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Checkbox } from '#components/ui/checkbox'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import { useCurrentOrg } from '#hooks/use-current-org'

const defaultSelected: IntegrationId[] = ['postgres', 'sentry']

export const Route = createFileRoute('/app/onboarding')({
  component: OnboardingPage,
})

function OnboardingPage() {
  const navigate = useNavigate()
  const { currentOrg, createOrg, isLoading } = useCurrentOrg()
  const [selected, setSelected] = useState<IntegrationId[]>(defaultSelected)
  const [hasLoadedPersistedState, setHasLoadedPersistedState] = useState(false)
  const [orgName, setOrgName] = useState('My workspace')
  const [isCreatingOrg, setIsCreatingOrg] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const integrationSetups = useQuery(
    api.onboarding.getIntegrationSetups,
    currentOrg ? { orgId: currentOrg._id } : 'skip',
  )
  const saveSelectedIntegrations = useMutation(api.onboarding.saveSelectedIntegrations)

  useEffect(() => {
    if (hasLoadedPersistedState || integrationSetups === undefined) return

    const persisted = integrationSetups
      .filter((setup) => setup.selected)
      .map((setup) => setup.integration)
    if (persisted.length > 0) setSelected(persisted)
    setHasLoadedPersistedState(true)
  }, [hasLoadedPersistedState, integrationSetups])

  function toggleIntegration(integration: IntegrationId) {
    setSelected((current) =>
      current.includes(integration)
        ? current.filter((item) => item !== integration)
        : [...current, integration],
    )
  }

  async function handleCreateOrg() {
    const name = orgName.trim()
    if (!name) return

    setIsCreatingOrg(true)
    try {
      await createOrg({ name })
    } finally {
      setIsCreatingOrg(false)
    }
  }

  async function handleSave() {
    if (!currentOrg) return

    setIsSaving(true)
    try {
      await saveSelectedIntegrations({ orgId: currentOrg._id, integrations: selected })
      await navigate({ to: '/app/install' })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="grid gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Step 1</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Choose integrations</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          These selections become metadata in Convex and shape the generated MCP install
          config. No API keys or database URLs are collected here.
        </p>
      </div>
      {!currentOrg ? (
        <Card>
          <CardHeader>
            <CardTitle>Create a workspace first</CardTitle>
            <CardDescription>
              Integration selections are stored against an organization record in Convex.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor="onboarding-org-name">Workspace name</Label>
              <Input
                id="onboarding-org-name"
                value={orgName}
                onChange={(event) => setOrgName(event.target.value)}
              />
            </div>
            <Button disabled={isLoading || isCreatingOrg || !orgName.trim()} onClick={handleCreateOrg}>
              {isCreatingOrg ? 'Creating...' : 'Create workspace'}
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {integrationCatalog.map((integration) => {
          const checked = selected.includes(integration.id)

          return (
            <button
              key={integration.id}
              type="button"
              className="text-left"
              onClick={() => toggleIntegration(integration.id)}
            >
              <Card className={checked ? 'border-primary shadow-sm' : 'hover:border-foreground/30'}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br ${integration.accent} text-sm font-semibold text-white`}
                    >
                      {integration.shortName}
                    </div>
                    <Checkbox checked={checked} aria-label={`Select ${integration.name}`} />
                  </div>
                  <CardTitle>{integration.name}</CardTitle>
                  <CardDescription>{integration.description}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <div className="flex flex-wrap gap-2">
                    {integration.headers
                      .filter((header) => header.required)
                      .map((header) => (
                        <Badge key={header.name} variant="secondary">
                          {header.name}
                        </Badge>
                      ))}
                  </div>
                  {checked ? (
                    <p className="inline-flex items-center gap-2 text-sm text-primary">
                      <Check className="size-4" /> Included in config
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </button>
          )
        })}
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{selected.length} integrations selected</p>
            <p className="text-sm text-muted-foreground">
              Next, generate an install config with placeholders for local-only secrets.
            </p>
          </div>
          <Button disabled={!currentOrg || isSaving} onClick={handleSave}>
            {isSaving ? 'Saving...' : 'Save and continue'}
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
