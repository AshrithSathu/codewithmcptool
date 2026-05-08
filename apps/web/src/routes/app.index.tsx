import { createFileRoute } from '@tanstack/react-router'
import { api } from '@data-mcp/backend/api'
import { integrationCatalog, stringifyInstallConfig, type IntegrationId } from '@data-mcp/shared'
import { Check, Copy } from 'lucide-react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { siConvex, siMongodb, siMysql, siPostgresql, siPosthog, siRedis, siSentry } from 'simple-icons'
import { useEffect, useRef } from 'react'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Checkbox } from '#components/ui/checkbox'
import { useCurrentOrg } from '#hooks/use-current-org'
import { useSetupWizard } from '#hooks/use-setup-wizard'

export const Route = createFileRoute('/app/')({
  component: SetupPage,
})

function SetupPage() {
  const { currentOrg, isLoading } = useCurrentOrg()
  const step = useSetupWizard((state) => state.step)
  const selectedIntegrations = useSetupWizard((state) => state.selectedIntegrations)
  const issuedToken = useSetupWizard((state) => state.issuedToken)
  const isSecretModalOpen = useSetupWizard((state) => state.isSecretModalOpen)
  const isSecretRevealed = useSetupWizard((state) => state.isSecretRevealed)
  const isSavingIntegrations = useSetupWizard((state) => state.isSavingIntegrations)
  const isIssuingToken = useSetupWizard((state) => state.isIssuingToken)
  const setStep = useSetupWizard((state) => state.setStep)
  const setSelectedIntegrations = useSetupWizard((state) => state.setSelectedIntegrations)
  const toggleIntegration = useSetupWizard((state) => state.toggleIntegration)
  const setIssuedToken = useSetupWizard((state) => state.setIssuedToken)
  const setIsSecretModalOpen = useSetupWizard((state) => state.setIsSecretModalOpen)
  const setIsSecretRevealed = useSetupWizard((state) => state.setIsSecretRevealed)
  const setIsSavingIntegrations = useSetupWizard((state) => state.setIsSavingIntegrations)
  const setIsIssuingToken = useSetupWizard((state) => state.setIsIssuingToken)
  const hydratedOrgId = useRef<string | null>(null)
  const integrationSetups = useQuery(
    api.onboarding.getIntegrationSetups,
    currentOrg ? { orgId: currentOrg._id } : 'skip',
  )
  const mcpTokens = useQuery(api.mcpTokens.listForOrg, currentOrg ? { orgId: currentOrg._id } : 'skip')
  const saveSelectedIntegrations = useMutation(api.onboarding.saveSelectedIntegrations)
  const issueMcpToken = useAction(api.mcpTokens.issueMcpToken)
  const persistedIntegrations =
    integrationSetups?.filter((setup) => setup.selected).map((setup) => setup.integration) ?? []
  const hasIntegrationChanges =
    integrationSetups !== undefined && !sameIntegrations(selectedIntegrations, persistedIntegrations)
  const isIntegrationStateLoading = Boolean(currentOrg) && integrationSetups === undefined
  const isSelectionHydrated = Boolean(currentOrg && hydratedOrgId.current === currentOrg._id)
  const selectedItems = integrationCatalog.filter((integration) =>
    selectedIntegrations.includes(integration.id),
  )
  const mcpServerUrl = import.meta.env.VITE_MCP_SERVER_URL ?? 'https://mcp.comie.dev/mcp'
  const installConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ?? 'mcp_live_GENERATE_A_TOKEN_BELOW',
    selectedIntegrations,
  })
  const displayInstallConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ? 'mcp_live_REVEAL_AND_COPY_FROM_MODAL' : 'mcp_live_GENERATE_A_TOKEN_BELOW',
    selectedIntegrations,
  })
  const dashboardInstallConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ? 'mcp_live_REVEAL_AND_COPY_FROM_MODAL' : 'mcp_live_REGENERATE_TO_COPY_FULL_TOKEN',
    selectedIntegrations,
  })
  const isDashboardLoading = Boolean(
    currentOrg?.onboardingComplete && (integrationSetups === undefined || mcpTokens === undefined || !isSelectionHydrated),
  )
  const shouldShowDashboard = Boolean(
    currentOrg?.onboardingComplete && integrationSetups !== undefined && mcpTokens !== undefined && mcpTokens.length > 0,
  )
  const activeStep = currentOrg?.onboardingComplete && mcpTokens !== undefined && mcpTokens.length === 0 ? 3 : step

  useEffect(() => {
    if (!currentOrg || integrationSetups === undefined) return
    if (hydratedOrgId.current === currentOrg._id) return

    const persisted = integrationSetups
      .filter((setup) => setup.selected)
      .map((setup) => setup.integration)
    if (persisted.length > 0) setSelectedIntegrations(persisted)
    hydratedOrgId.current = currentOrg._id
  }, [currentOrg, integrationSetups, setSelectedIntegrations])

  async function handleSaveIntegrations() {
    if (!currentOrg || selectedIntegrations.length === 0) return

    setIsSavingIntegrations(true)
    try {
      await saveSelectedIntegrations({ orgId: currentOrg._id, integrations: selectedIntegrations })
      setIssuedToken(null)
      setStep(3)
    } finally {
      setIsSavingIntegrations(false)
    }
  }

  function handleToggleIntegration(integration: (typeof integrationCatalog)[number]['id']) {
    toggleIntegration(integration)
    setIssuedToken(null)
    setIsSecretModalOpen(false)
    setIsSecretRevealed(false)
  }

  async function handleIssueToken() {
    if (!currentOrg || selectedIntegrations.length === 0 || hasIntegrationChanges) return

    setIsIssuingToken(true)
    try {
      const result = await issueMcpToken({
        orgId: currentOrg._id,
        name: 'Workspace MCP token',
        enabledIntegrations: selectedIntegrations,
      })
      setIssuedToken(result.token)
      setIsSecretRevealed(false)
      setIsSecretModalOpen(true)
    } finally {
      setIsIssuingToken(false)
    }
  }

  if (isDashboardLoading) {
    return (
      <section className="grid gap-6">
        <div className="grid gap-3">
          <h1 className="text-4xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Loading your workspace...</p>
        </div>
      </section>
    )
  }

  if (shouldShowDashboard) {
    return (
      <section className="grid gap-6">
        <OneTimeSecretDialog
          installConfig={installConfig}
          isOpen={isSecretModalOpen && Boolean(issuedToken)}
          isRevealed={isSecretRevealed}
          onOpenChange={setIsSecretModalOpen}
          onRevealChange={setIsSecretRevealed}
          token={issuedToken}
        />

        <div className="grid gap-2">
          <h1 className="text-4xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Manage your Comie workspace, selected providers, and MCP install config.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Workspace</CardTitle>
              <CardDescription>{currentOrg?.name}</CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{persistedIntegrations.length} providers</CardTitle>
              <CardDescription>Currently enabled for this workspace.</CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{mcpTokens?.length ?? 0} tokens</CardTitle>
              <CardDescription>
                {mcpTokens?.[0] ? `Latest prefix: ${mcpTokens[0].tokenPrefix}` : 'Generate a token to connect.'}
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Selected providers</CardTitle>
            <CardDescription>These providers are included in your MCP workspace.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {selectedItems.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {selectedItems.map((integration) => (
                  <div key={integration.id} className="rounded-xl border bg-muted/30 p-4">
                    <div className="flex items-center gap-3">
                      <ProviderLogo integration={integration.id} size="md" />
                      <div>
                        <p className="font-medium">{integration.name}</p>
                        <p className="line-clamp-2 text-sm text-muted-foreground">{integration.description}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
                No providers selected yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Modify integrations</CardTitle>
            <CardDescription>Add or remove tools. Save changes, then generate a new token.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {hasIntegrationChanges ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
                Integration changes are not saved yet. Existing tokens will not include these changes.
              </div>
            ) : null}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {integrationCatalog.map((integration) => {
                const checked = selectedIntegrations.includes(integration.id)

                return (
                  <button
                    key={integration.id}
                    type="button"
                    className="text-left"
                    onClick={() => handleToggleIntegration(integration.id)}
                  >
                    <div
                      className={`grid gap-3 rounded-xl border bg-background p-4 transition ${
                        checked ? 'border-primary shadow-sm' : 'hover:border-foreground/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <ProviderLogo integration={integration.id} size="sm" />
                        <Checkbox checked={checked} aria-label={`Select ${integration.name}`} />
                      </div>
                      <p className="font-medium">{integration.name}</p>
                    </div>
                  </button>
                )
              })}
            </div>
            <Button
              className="w-fit"
              disabled={
                !currentOrg ||
                selectedIntegrations.length === 0 ||
                isIntegrationStateLoading ||
                isSavingIntegrations ||
                !hasIntegrationChanges
              }
              onClick={handleSaveIntegrations}
            >
              {isSavingIntegrations ? 'Saving...' : hasIntegrationChanges ? 'Save changes' : 'Saved'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Install config</CardTitle>
            <CardDescription>
              Generate a new token when you need the full one-time secret or after provider changes.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Workspace token</p>
                  <p className="text-sm text-muted-foreground">
                    {issuedToken
                      ? 'A new one-time token is ready to copy.'
                      : `Existing token prefix: ${mcpTokens?.[0]?.tokenPrefix ?? 'none'}`}
                  </p>
                </div>
                <Button
                  disabled={
                    !currentOrg ||
                    selectedIntegrations.length === 0 ||
                    isIntegrationStateLoading ||
                    hasIntegrationChanges ||
                    isIssuingToken
                  }
                  onClick={handleIssueToken}
                >
                  {isIssuingToken ? 'Generating...' : issuedToken ? 'Regenerate token' : 'Generate new token'}
                </Button>
              </div>
              {issuedToken ? (
                <div className="mt-4 flex flex-col gap-3 rounded-xl border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">Token generated. Full value is hidden after this session.</p>
                  <Button variant="outline" size="sm" onClick={() => setIsSecretModalOpen(true)}>
                    Open one-time secret
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">Install JSON</p>
                <Button
                  disabled={!issuedToken}
                  variant="outline"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(installConfig)}
                >
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
              {!issuedToken ? (
                <p className="text-sm text-muted-foreground">
                  Generate a new token to copy a complete install config. Existing full tokens cannot be shown again.
                </p>
              ) : null}
              <pre className="overflow-x-auto rounded-2xl bg-zinc-950 p-5 text-sm text-zinc-100">
                <code>{dashboardInstallConfig}</code>
              </pre>
            </div>
          </CardContent>
        </Card>
      </section>
    )
  }

  return (
    <section className="grid gap-6">
      <OneTimeSecretDialog
        installConfig={installConfig}
        isOpen={isSecretModalOpen && Boolean(issuedToken)}
        isRevealed={isSecretRevealed}
        onOpenChange={setIsSecretModalOpen}
        onRevealChange={setIsSecretRevealed}
        token={issuedToken}
      />

      <div className="grid gap-3">
        <h1 className="text-4xl font-semibold tracking-tight">Setup</h1>
        <div className="grid gap-2 sm:grid-cols-3">
          <StepPill
            active={activeStep === 1}
            done={Boolean(currentOrg)}
            label="Step 1"
            onClick={() => setStep(1)}
            title="Workspace"
          />
          <StepPill
            active={activeStep === 2}
            disabled={!currentOrg}
            done={selectedIntegrations.length > 0}
            label="Step 2"
            onClick={() => setStep(2)}
            title="Tools"
          />
          <StepPill
            active={activeStep === 3}
            disabled={!currentOrg || selectedIntegrations.length === 0}
            done={Boolean(issuedToken)}
            label="Step 3"
            onClick={() => setStep(3)}
            title="Install"
          />
        </div>
      </div>

      {activeStep === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Step 1: Workspace</CardTitle>
            <CardDescription>Your default workspace is created automatically when you sign in.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {currentOrg ? (
              <div className="rounded-xl border bg-muted/40 px-4 py-3">
                <p className="font-medium">{currentOrg.name}</p>
                <p className="text-sm text-muted-foreground">Workspace ready.</p>
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/40 px-4 py-3">
                <p className="font-medium">Preparing workspace...</p>
                <p className="text-sm text-muted-foreground">This should only take a moment after login.</p>
              </div>
            )}
            <Button className="w-fit" disabled={isLoading || !currentOrg} onClick={() => setStep(2)}>
              Continue
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {activeStep === 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Step 2: Choose tools</CardTitle>
            <CardDescription>Select what your AI client should be able to use.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {!currentOrg ? (
              <div className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
                Create a workspace in Step 1 first.
              </div>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {integrationCatalog.map((integration) => {
                const checked = selectedIntegrations.includes(integration.id)

                return (
                  <button
                    key={integration.id}
                    type="button"
                    className="text-left"
                    onClick={() => handleToggleIntegration(integration.id)}
                  >
                    <Card className={checked ? 'border-primary shadow-sm' : 'hover:border-foreground/30'}>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-4">
                          <ProviderLogo integration={integration.id} size="lg" />
                          <Checkbox checked={checked} aria-label={`Select ${integration.name}`} />
                        </div>
                        <CardTitle>{integration.name}</CardTitle>
                        <CardDescription>{integration.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {checked ? (
                          <p className="inline-flex items-center gap-2 text-sm text-primary">
                            <Check className="size-4" /> Selected
                          </p>
                        ) : null}
                      </CardContent>
                    </Card>
                  </button>
                )
              })}
            </div>
            <Button
              className="w-fit"
              disabled={!currentOrg || selectedIntegrations.length === 0 || isSavingIntegrations}
              onClick={handleSaveIntegrations}
            >
              {isSavingIntegrations ? 'Saving...' : 'Save and continue'}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {activeStep === 3 ? (
        <Card>
          <CardHeader>
            <CardTitle>Step 3: Generate install config</CardTitle>
            <CardDescription>Copy this into your AI client, then fill private keys locally.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {selectedItems.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {selectedItems.map((integration) => (
                  <Badge key={integration.id} variant="secondary">{integration.name}</Badge>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
                Choose at least one tool in Step 2 first.
              </div>
            )}

            <div className="grid gap-4 rounded-xl border bg-muted/30 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">Modify integrations</p>
                  <p className="text-sm text-muted-foreground">
                    Add or remove tools anytime. Save changes before generating a new token.
                  </p>
                  {hasIntegrationChanges ? (
                    <p className="mt-2 text-sm text-amber-600">
                      Integration changes are not saved yet. Existing tokens will not include these changes.
                    </p>
                  ) : null}
                </div>
                <Button
                  className="w-fit"
                  disabled={
                    !currentOrg ||
                    selectedIntegrations.length === 0 ||
                    isIntegrationStateLoading ||
                    isSavingIntegrations ||
                    !hasIntegrationChanges
                  }
                  onClick={handleSaveIntegrations}
                >
                  {isSavingIntegrations ? 'Saving...' : hasIntegrationChanges ? 'Save changes' : 'Saved'}
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {integrationCatalog.map((integration) => {
                  const checked = selectedIntegrations.includes(integration.id)

                  return (
                    <button
                      key={integration.id}
                      type="button"
                      className="text-left"
                      onClick={() => handleToggleIntegration(integration.id)}
                    >
                      <div
                        className={`grid gap-3 rounded-xl border bg-background p-4 transition ${
                          checked ? 'border-primary shadow-sm' : 'hover:border-foreground/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <ProviderLogo integration={integration.id} size="sm" />
                          <Checkbox checked={checked} aria-label={`Select ${integration.name}`} />
                        </div>
                        <p className="font-medium">{integration.name}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Workspace token</p>
                  <p className="text-sm text-muted-foreground">
                    The full token is shown once. Generate a new one if you lose it.
                  </p>
                  {mcpTokens && mcpTokens.length > 0 && !issuedToken ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Existing token prefix: {mcpTokens[0]?.tokenPrefix}
                    </p>
                  ) : null}
                </div>
                <Button
                  disabled={
                    !currentOrg ||
                    selectedIntegrations.length === 0 ||
                    isIntegrationStateLoading ||
                    hasIntegrationChanges ||
                    isIssuingToken
                  }
                  onClick={handleIssueToken}
                >
                  {isIssuingToken ? 'Generating...' : issuedToken ? 'Regenerate token' : 'Generate token'}
                </Button>
              </div>
              {issuedToken ? (
                <div className="mt-4 flex flex-col gap-3 rounded-xl border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">Token generated. Full value is hidden after this session.</p>
                  <Button variant="outline" size="sm" onClick={() => setIsSecretModalOpen(true)}>
                    Open one-time secret
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">Install JSON</p>
                <Button
                  disabled={!issuedToken}
                  variant="outline"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(installConfig)}
                >
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-2xl bg-zinc-950 p-5 text-sm text-zinc-100">
                <code>{displayInstallConfig}</code>
              </pre>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </section>
  )
}

function OneTimeSecretDialog({
  installConfig,
  isOpen,
  isRevealed,
  onOpenChange,
  onRevealChange,
  token,
}: {
  installConfig: string
  isOpen: boolean
  isRevealed: boolean
  onOpenChange: (isOpen: boolean) => void
  onRevealChange: (isRevealed: boolean) => void
  token: string | null
}) {
  if (!token) return null

  const maskedToken = '*'.repeat(Math.min(token.length, 48))

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 gap-5 rounded-2xl border bg-background p-6 shadow-2xl">
          <div className="grid gap-2">
            <DialogPrimitive.Title className="text-2xl font-semibold tracking-tight">
              One-time secret
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">
              This token is shown once. Copy it now and store it locally. We only keep a hash.
            </DialogPrimitive.Description>
          </div>

          <div className="grid gap-3 rounded-xl border bg-muted/40 p-4">
            <p className="text-sm font-medium">Workspace token</p>
            <div className="rounded-lg border bg-background p-3 font-mono text-xs break-all">
              {isRevealed ? token : maskedToken}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => onRevealChange(!isRevealed)}>
                {isRevealed ? 'Hide' : 'Reveal'}
              </Button>
              <Button onClick={() => navigator.clipboard.writeText(token)}>
                <Copy className="size-4" /> Copy token
              </Button>
              <Button variant="outline" onClick={() => navigator.clipboard.writeText(installConfig)}>
                Copy install JSON
              </Button>
            </div>
          </div>

          <div className="flex justify-end">
            <DialogPrimitive.Close asChild>
              <Button variant="outline">Close</Button>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function StepPill({
  active,
  disabled,
  done,
  label,
  onClick,
  title,
}: {
  active: boolean
  disabled?: boolean
  done: boolean
  label: string
  onClick: () => void
  title: string
}) {
  return (
    <button
      type="button"
      className={`rounded-2xl border p-4 text-left transition ${
        active ? 'border-primary bg-primary/5' : 'bg-card hover:border-foreground/30 hover:bg-muted/30'
      } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      disabled={disabled}
      onClick={onClick}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="font-medium">{title}</p>
        {done ? <Check className="size-4 text-primary" /> : null}
      </div>
    </button>
  )
}

const providerIcons = {
  postgres: siPostgresql,
  mysql: siMysql,
  convex: siConvex,
  posthog: siPosthog,
  redis: siRedis,
  mongodb: siMongodb,
  sentry: siSentry,
} satisfies Record<IntegrationId, { hex: string; path: string; title: string }>

function ProviderLogo({ integration, size }: { integration: IntegrationId; size: 'sm' | 'md' | 'lg' }) {
  const icon = providerIcons[integration]
  const sizeClass = size === 'lg' ? 'size-12 rounded-2xl' : size === 'md' ? 'size-10 rounded-xl' : 'size-9 rounded-xl'
  const iconSizeClass = size === 'lg' ? 'size-7' : size === 'md' ? 'size-6' : 'size-5'

  return (
    <span
      className={`flex shrink-0 items-center justify-center border bg-white shadow-sm ${sizeClass}`}
      style={{ color: `#${icon.hex}` }}
    >
      <svg className={iconSizeClass} role="img" aria-label={`${icon.title} logo`} viewBox="0 0 24 24">
        <path fill="currentColor" d={icon.path} />
      </svg>
    </span>
  )
}

function sameIntegrations(left: string[], right: string[]) {
  if (left.length !== right.length) return false

  const rightSet = new Set(right)
  return left.every((integration) => rightSet.has(integration))
}
