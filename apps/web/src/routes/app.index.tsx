import { createFileRoute } from '@tanstack/react-router'
import { api } from '@data-mcp/backend/api'
import {
  getHeadersForAuthOption,
  getSelectedAuthOptionId,
  integrationCatalog,
  isHeaderRequiredForAuthOption,
  mcpInstallClients,
  mcpInstallScopes,
  stringifyInstallConfig,
  type IntegrationAuthSelections,
  type IntegrationId,
  type McpInstallClientId,
  type McpInstallScopeId,
} from '@data-mcp/shared'
import { Check, Copy } from 'lucide-react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useEffect, useState, type ReactNode } from 'react'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Checkbox } from '#components/ui/checkbox'
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs'
import { useAnalyticsCapture } from '#lib/analytics'
import { useCurrentOrg } from '#hooks/use-current-org'
import { useSetupWizard } from '#hooks/use-setup-wizard'

export const Route = createFileRoute('/app/')({
  component: SetupPage,
})

function SetupPage() {
  const captureAnalytics = useAnalyticsCapture()
  const [selectedAuthOptions, setSelectedAuthOptions] = useState<IntegrationAuthSelections>({})
  const [selectedInstallClient, setSelectedInstallClient] = useState<McpInstallClientId>('claude-code')
  const [selectedInstallScope, setSelectedInstallScope] = useState<McpInstallScopeId>('local')
  const { currentOrg, isLoading } = useCurrentOrg()
  const step = useSetupWizard((state) => state.step)
  const selectedIntegrations = useSetupWizard((state) => state.selectedIntegrations)
  const issuedToken = useSetupWizard((state) => state.issuedToken)
  const isSecretModalOpen = useSetupWizard((state) => state.isSecretModalOpen)
  const isSecretRevealed = useSetupWizard((state) => state.isSecretRevealed)
  const isSavingIntegrations = useSetupWizard((state) => state.isSavingIntegrations)
  const isIssuingToken = useSetupWizard((state) => state.isIssuingToken)
  const hydratedOrgId = useSetupWizard((state) => state.hydratedOrgId)
  const setStep = useSetupWizard((state) => state.setStep)
  const setSelectedIntegrations = useSetupWizard((state) => state.setSelectedIntegrations)
  const setHydratedOrgId = useSetupWizard((state) => state.setHydratedOrgId)
  const toggleIntegration = useSetupWizard((state) => state.toggleIntegration)
  const setIssuedToken = useSetupWizard((state) => state.setIssuedToken)
  const setIsSecretModalOpen = useSetupWizard((state) => state.setIsSecretModalOpen)
  const setIsSecretRevealed = useSetupWizard((state) => state.setIsSecretRevealed)
  const setIsSavingIntegrations = useSetupWizard((state) => state.setIsSavingIntegrations)
  const setIsIssuingToken = useSetupWizard((state) => state.setIsIssuingToken)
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
  const isSelectionHydrated = Boolean(currentOrg && hydratedOrgId === currentOrg._id)
  const selectedItems = integrationCatalog.filter((integration) =>
    selectedIntegrations.includes(integration.id),
  )
  const mcpServerUrl = import.meta.env.VITE_MCP_SERVER_URL ?? 'https://mcp.comie.dev/mcp'
  const installConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ?? 'mcp_live_GENERATE_A_TOKEN_BELOW',
    selectedIntegrations,
    selectedAuthOptions,
  }, selectedInstallClient)
  const displayInstallConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ? 'mcp_live_REVEAL_AND_COPY_FROM_MODAL' : 'mcp_live_GENERATE_A_TOKEN_BELOW',
    selectedIntegrations,
    selectedAuthOptions,
  }, selectedInstallClient)
  const dashboardInstallConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ? 'mcp_live_REVEAL_AND_COPY_FROM_MODAL' : 'mcp_live_REGENERATE_TO_COPY_FULL_TOKEN',
    selectedIntegrations,
    selectedAuthOptions,
  }, selectedInstallClient)
  const isDashboardLoading = Boolean(
    currentOrg?.onboardingComplete && (integrationSetups === undefined || mcpTokens === undefined || !isSelectionHydrated),
  )
  const shouldShowDashboard = Boolean(
    currentOrg?.onboardingComplete && integrationSetups !== undefined && mcpTokens !== undefined && mcpTokens.length > 0,
  )
  const activeStep = currentOrg?.onboardingComplete && mcpTokens !== undefined && mcpTokens.length === 0 ? 3 : step

  useEffect(() => {
    if (!currentOrg || integrationSetups === undefined) return
    if (hydratedOrgId === currentOrg._id) return

    const persisted = integrationSetups
      .filter((setup) => setup.selected)
      .map((setup) => setup.integration)
    if (persisted.length > 0) setSelectedIntegrations(persisted)
    setHydratedOrgId(currentOrg._id)
  }, [currentOrg, hydratedOrgId, integrationSetups, setHydratedOrgId, setSelectedIntegrations])

  async function handleSaveIntegrations() {
    if (!currentOrg || selectedIntegrations.length === 0) return

    setIsSavingIntegrations(true)
    try {
      await saveSelectedIntegrations({ orgId: currentOrg._id, integrations: selectedIntegrations })
      setIssuedToken(null)
      setStep(3)
      captureAnalytics('integrations saved', {
        integrations: selectedIntegrations,
        selected_integration_count: selectedIntegrations.length,
      })
    } finally {
      setIsSavingIntegrations(false)
    }
  }

  function handleToggleIntegration(integration: (typeof integrationCatalog)[number]['id']) {
    const isSelected = selectedIntegrations.includes(integration)
    toggleIntegration(integration)
    setIssuedToken(null)
    setIsSecretModalOpen(false)
    setIsSecretRevealed(false)
    captureAnalytics('integration toggled', {
      integration,
      selected: !isSelected,
      selected_integration_count: selectedIntegrations.length + (isSelected ? -1 : 1),
    })
  }

  function handleSelectAuthOption(integrationId: IntegrationId, authOptionId: string) {
    setSelectedAuthOptions((current) => ({ ...current, [integrationId]: authOptionId }))
    captureAnalytics('integration auth option selected', {
      auth_option: authOptionId,
      integration: integrationId,
    })
  }

  function handleSelectInstallClient(client: McpInstallClientId) {
    setSelectedInstallClient(client)
    captureAnalytics('install client selected', { install_client: client })
  }

  function handleSelectInstallScope(scope: McpInstallScopeId) {
    setSelectedInstallScope(scope)
    captureAnalytics('install scope selected', { install_scope: scope })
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
      captureAnalytics('mcp token issued', {
        enabled_integration_count: selectedIntegrations.length,
        enabled_integrations: selectedIntegrations,
      })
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
            <ProviderConfigPanel
              integrations={selectedItems}
              onSelectAuthOption={handleSelectAuthOption}
              selectedAuthOptions={selectedAuthOptions}
            />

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

            <InstallConfigOutput
              canCopy={Boolean(issuedToken)}
              copyValue={installConfig}
              displayValue={dashboardInstallConfig}
              onSelectClient={handleSelectInstallClient}
              onSelectScope={handleSelectInstallScope}
              selectedClient={selectedInstallClient}
              selectedScope={selectedInstallScope}
            >
              {!issuedToken ? (
                <p className="text-sm text-muted-foreground">
                  Generate a new token to copy a complete install config. Existing full tokens cannot be shown again.
                </p>
              ) : null}
            </InstallConfigOutput>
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
            <ProviderConfigPanel
              integrations={selectedItems}
              onSelectAuthOption={handleSelectAuthOption}
              selectedAuthOptions={selectedAuthOptions}
            />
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

            <ProviderConfigPanel
              integrations={selectedItems}
              onSelectAuthOption={handleSelectAuthOption}
              selectedAuthOptions={selectedAuthOptions}
            />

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

            <InstallConfigOutput
              canCopy={Boolean(issuedToken)}
              copyValue={installConfig}
              displayValue={displayInstallConfig}
              onSelectClient={handleSelectInstallClient}
              onSelectScope={handleSelectInstallScope}
              selectedClient={selectedInstallClient}
              selectedScope={selectedInstallScope}
            />
          </CardContent>
        </Card>
      ) : null}
    </section>
  )
}

function InstallConfigOutput({
  canCopy,
  children,
  copyValue,
  displayValue,
  onSelectClient,
  onSelectScope,
  selectedClient,
  selectedScope,
}: {
  canCopy: boolean
  children?: ReactNode
  copyValue: string
  displayValue: string
  onSelectClient: (client: McpInstallClientId) => void
  onSelectScope: (scope: McpInstallScopeId) => void
  selectedClient: McpInstallClientId
  selectedScope: McpInstallScopeId
}) {
  const captureAnalytics = useAnalyticsCapture()
  const selectedClientInfo = mcpInstallClients.find((client) => client.id === selectedClient) ?? mcpInstallClients[0]
  const selectedScopeInfo = mcpInstallScopes.find((scope) => scope.id === selectedScope) ?? mcpInstallScopes[0]
  const installLabel = `Install ${selectedClientInfo.language.toUpperCase()}`

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-xl border bg-muted/30 p-4">
        <div className="grid gap-2">
          <p className="font-medium">AI client</p>
          <Tabs value={selectedClient} onValueChange={(value) => onSelectClient(value as McpInstallClientId)}>
            <TabsList className="grid w-full grid-cols-2 gap-1 p-1 group-data-horizontal/tabs:h-auto md:grid-cols-4">
              {mcpInstallClients.map((client) => (
                <TabsTrigger key={client.id} value={client.id} className="h-auto min-h-10 px-3 py-2 data-active:shadow-none">
                  {client.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="grid gap-2">
          <p className="font-medium">Install scope</p>
          <Tabs value={selectedScope} onValueChange={(value) => onSelectScope(value as McpInstallScopeId)}>
            <TabsList className="grid w-full grid-cols-2 gap-1 p-1 group-data-horizontal/tabs:h-auto sm:w-fit sm:min-w-80">
              {mcpInstallScopes.map((scope) => (
                <TabsTrigger key={scope.id} value={scope.id} className="h-auto min-h-10 px-3 py-2 data-active:shadow-none">
                  {scope.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="rounded-xl border bg-background p-3">
            <p className="text-sm font-medium">{selectedClientInfo.scopePaths[selectedScope]}</p>
            <p className="mt-1 text-xs text-muted-foreground">{selectedScopeInfo.description}</p>
            {selectedScope === 'project' ? (
              <p className="mt-2 text-xs text-amber-700">
                Project-scoped files can be committed. Do not commit this config with real tokens or customer secrets; replace them with env references or placeholders first.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-medium">{installLabel}</p>
            <p className="mt-1 text-sm text-muted-foreground">{selectedClientInfo.description}</p>
          </div>
          <Button
            disabled={!canCopy}
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(copyValue)
              captureAnalytics('install config copied', {
                install_client: selectedClient,
                install_language: selectedClientInfo.language,
                install_scope: selectedScope,
              })
            }}
          >
            <Copy className="size-4" /> Copy
          </Button>
        </div>
        {children}
        <pre className="overflow-x-auto rounded-2xl bg-zinc-950 p-5 text-sm text-zinc-100">
          <code>{displayValue}</code>
        </pre>
      </div>
    </div>
  )
}

function ProviderConfigPanel({
  integrations,
  onSelectAuthOption,
  selectedAuthOptions,
}: {
  integrations: Array<(typeof integrationCatalog)[number]>
  onSelectAuthOption: (integrationId: IntegrationId, authOptionId: string) => void
  selectedAuthOptions: IntegrationAuthSelections
}) {
  if (integrations.length === 0) return null

  return (
    <div className="grid gap-4 rounded-xl border bg-muted/30 p-4">
      <div className="grid gap-1">
        <p className="font-medium">Provider connection options</p>
        <p className="text-sm text-muted-foreground">
          Choose one auth method where there are alternatives. Required headers must be filled; optional headers can be edited or removed from the final config.
        </p>
      </div>

      <div className="grid gap-4">
        {integrations.map((integration) => {
          const selectedAuthOptionId = getSelectedAuthOptionId(integration, selectedAuthOptions)
          const visibleHeaders = getHeadersForAuthOption(integration, selectedAuthOptionId)

          return (
            <div key={integration.id} className="grid gap-4 rounded-xl border bg-background p-4">
              <div className="flex items-start gap-3">
                <ProviderLogo integration={integration.id} size="sm" />
                <div className="grid gap-1">
                  <p className="font-medium">{integration.name}</p>
                  <p className="text-sm text-muted-foreground">{integration.description}</p>
                </div>
              </div>

              {integration.authOptions?.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {integration.authOptions.map((option) => {
                    const selected = option.id === selectedAuthOptionId

                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`rounded-xl border p-3 text-left transition ${
                          selected ? 'border-primary bg-primary/5 shadow-sm' : 'hover:border-foreground/30'
                        }`}
                        onClick={() => onSelectAuthOption(integration.id, option.id)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium">{option.name}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{option.description}</p>
                          </div>
                          {selected ? <Check className="mt-0.5 size-4 shrink-0 text-primary" /> : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-xl border bg-muted/20 p-3 text-sm text-muted-foreground">
                  One configuration method is available for this provider.
                </div>
              )}

              <div className="grid gap-2">
                <p className="text-sm font-medium">Headers in the generated config</p>
                <div className="grid gap-2">
                  {visibleHeaders.map((header) => {
                    const required = isHeaderRequiredForAuthOption(header, selectedAuthOptionId)

                    return (
                      <div key={header.name} className="rounded-lg border bg-muted/20 p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded bg-background px-2 py-1 text-xs">{header.name}</code>
                          <Badge variant={required ? 'default' : 'outline'}>
                            {required ? 'Required' : 'Optional'}
                          </Badge>
                          {header.secret ? <Badge variant="secondary">Secret</Badge> : null}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">{header.description}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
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
  const captureAnalytics = useAnalyticsCapture()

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
              <Button
                variant="outline"
                onClick={() => {
                  onRevealChange(!isRevealed)
                  captureAnalytics(isRevealed ? 'mcp token hidden' : 'mcp token revealed')
                }}
              >
                {isRevealed ? 'Hide' : 'Reveal'}
              </Button>
              <Button
                onClick={() => {
                  void navigator.clipboard.writeText(token)
                  captureAnalytics('mcp token copied')
                }}
              >
                <Copy className="size-4" /> Copy token
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(installConfig)
                  captureAnalytics('one-time install config copied')
                }}
              >
                Copy install config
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

function ProviderLogo({ integration, size }: { integration: IntegrationId; size: 'sm' | 'md' | 'lg' }) {
  const sizeClass = size === 'lg' ? 'size-14 rounded-2xl' : size === 'md' ? 'size-11 rounded-xl' : 'size-10 rounded-xl'
  const iconSizeClass = size === 'lg' ? 'size-9' : size === 'md' ? 'size-7' : 'size-6'

  return (
    <span
      className={`flex shrink-0 items-center justify-center border border-border/70 bg-white shadow-sm ${sizeClass}`}
      title={providerLogoTitles[integration]}
    >
      <ProviderLogoSvg integration={integration} className={iconSizeClass} />
    </span>
  )
}

const providerLogoTitles = {
  postgres: 'PostgreSQL',
  mysql: 'MySQL',
  convex: 'Convex',
  posthog: 'PostHog',
  redis: 'Redis',
  mongodb: 'MongoDB',
  sentry: 'Sentry',
  railway: 'Railway',
  'gcp-logging': 'Google Cloud Logging',
} satisfies Record<IntegrationId, string>

function ProviderLogoSvg({ className, integration }: { className: string; integration: IntegrationId }) {
  switch (integration) {
    case 'postgres':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" xmlSpace="preserve" viewBox="0 0 432.071 445.383" role="img" aria-label="PostgreSQL logo">
          <g style={{ fillRule: 'nonzero', clipRule: 'nonzero', fill: 'none', stroke: '#fff', strokeWidth: 12.4651, strokeLinecap: 'round', strokeLinejoin: 'round', strokeMiterlimit: 4 }}>
            <path d="M323.205 324.227c2.833-23.601 1.984-27.062 19.563-23.239l4.463.392c13.517.615 31.199-2.174 41.587-7 22.362-10.376 35.622-27.7 13.572-23.148-50.297 10.376-53.755-6.655-53.755-6.655 53.111-78.803 75.313-178.836 56.149-203.322-52.27-66.789-142.748-35.206-144.262-34.386l-.482.089c-9.938-2.062-21.06-3.294-33.554-3.496-22.761-.374-40.032 5.967-53.133 15.904 0 0-161.408-66.498-153.899 83.628 1.597 31.936 45.777 241.655 98.47 178.31 19.259-23.163 37.871-42.748 37.871-42.748 9.242 6.14 20.307 9.272 31.912 8.147l.897-.765c-.281 2.876-.157 5.689.359 9.019-13.572 15.167-9.584 17.83-36.723 23.416-27.457 5.659-11.326 15.734-.797 18.367 12.768 3.193 42.305 7.716 62.268-20.224l-.795 3.188c5.325 4.26 4.965 30.619 5.72 49.452.756 18.834 2.017 36.409 5.856 46.771 3.839 10.36 8.369 37.05 44.036 29.406 29.809-6.388 52.6-15.582 54.677-101.107" style={{ fill: '#000', stroke: '#000', strokeWidth: 37.3953, strokeLinecap: 'butt', strokeLinejoin: 'miter' }} />
            <path stroke="none" d="M402.395 271.23c-50.302 10.376-53.76-6.655-53.76-6.655 53.111-78.808 75.313-178.843 56.153-203.326-52.27-66.785-142.752-35.2-144.262-34.38l-.486.087c-9.938-2.063-21.06-3.292-33.56-3.496-22.761-.373-40.026 5.967-53.127 15.902 0 0-161.411-66.495-153.904 83.63 1.597 31.938 45.776 241.657 98.471 178.312 19.26-23.163 37.869-42.748 37.869-42.748 9.243 6.14 20.308 9.272 31.908 8.147l.901-.765c-.28 2.876-.152 5.689.361 9.019-13.575 15.167-9.586 17.83-36.723 23.416-27.459 5.659-11.328 15.734-.796 18.367 12.768 3.193 42.307 7.716 62.266-20.224l-.796 3.188c5.319 4.26 9.054 27.711 8.428 48.969-.626 21.259-1.044 35.854 3.147 47.254 4.191 11.4 8.368 37.05 44.042 29.406 29.809-6.388 45.256-22.942 47.405-50.555 1.525-19.631 4.976-16.729 5.194-34.28l2.768-8.309c3.192-26.611.507-35.196 18.872-31.203l4.463.392c13.517.615 31.208-2.174 41.591-7 22.358-10.376 35.618-27.7 13.573-23.148z" style={{ fill: '#336791', stroke: 'none' }} />
            <path d="M215.866 286.484c-1.385 49.516.348 99.377 5.193 111.495 4.848 12.118 15.223 35.688 50.9 28.045 29.806-6.39 40.651-18.756 45.357-46.051 3.466-20.082 10.148-75.854 11.005-87.281M173.104 38.256S11.583-27.76 19.092 122.365c1.597 31.938 45.779 241.664 98.473 178.316 19.256-23.166 36.671-41.335 36.671-41.335M260.349 26.207c-5.591 1.753 89.848-34.889 144.087 34.417 19.159 24.484-3.043 124.519-56.153 203.329" />
            <path d="M348.282 263.953s3.461 17.036 53.764 6.653c22.04-4.552 8.776 12.774-13.577 23.155-18.345 8.514-59.474 10.696-60.146-1.069-1.729-30.355 21.647-21.133 19.96-28.739-1.525-6.85-11.979-13.573-18.894-30.338-6.037-14.633-82.796-126.849 21.287-110.183 3.813-.789-27.146-99.002-124.553-100.599-97.385-1.597-94.19 119.762-94.19 119.762" style={{ strokeLinejoin: 'bevel' }} />
            <path d="M188.604 274.334c-13.577 15.166-9.584 17.829-36.723 23.417-27.459 5.66-11.326 15.733-.797 18.365 12.768 3.195 42.307 7.718 62.266-20.229 6.078-8.509-.036-22.086-8.385-25.547-4.034-1.671-9.428-3.765-16.361 3.994z" />
            <path d="M187.715 274.069c-1.368-8.917 2.93-19.528 7.536-31.942 6.922-18.626 22.893-37.255 10.117-96.339-9.523-44.029-73.396-9.163-73.436-3.193-.039 5.968 2.889 30.26-1.067 58.548-5.162 36.913 23.488 68.132 56.479 64.938" />
            <path d="M172.517 141.7c-.288 2.039 3.733 7.48 8.976 8.207 5.234.73 9.714-3.522 9.998-5.559.284-2.039-3.732-4.285-8.977-5.015-5.237-.731-9.719.333-9.996 2.367z" style={{ fill: '#fff', strokeWidth: 4.155, strokeLinecap: 'butt', strokeLinejoin: 'miter' }} />
            <path d="M331.941 137.543c.284 2.039-3.732 7.48-8.976 8.207-5.238.73-9.718-3.522-10.005-5.559-.277-2.039 3.74-4.285 8.979-5.015 5.239-.73 9.718.333 10.002 2.368z" style={{ fill: '#fff', strokeWidth: 2.0775, strokeLinecap: 'butt', strokeLinejoin: 'miter' }} />
            <path d="M350.676 123.432c.863 15.994-3.445 26.888-3.988 43.914-.804 24.748 11.799 53.074-7.191 81.435" />
          </g>
        </svg>
      )
    case 'mysql':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid" viewBox="0 0 256 252" role="img" aria-label="MySQL logo">
          <path fill="#00546B" d="M236 194c-14 0-25 1-34 5-3 1-7 1-7 4l3 6c2 3 5 8 9 11l11 8 21 10 11 9 6 4-3-6-5-5c-5-7-11-13-18-18-6-3-18-9-20-15h-1l12-3 18-3 8-2v-2l-9-10c-8-8-18-15-28-22l-18-8c-2-1-6-2-7-4l-7-13-15-30-8-20c-18-30-38-48-68-65-6-4-14-5-22-7l-13-1-8-6C34 5 8-9 1 9c-5 11 7 22 11 28l9 13 3 9c3 8 5 17 9 24l6 10c2 2 4 3 5 6-3 4-3 9-4 13-7 20-4 44 5 59 2 4 9 14 18 10 8-3 6-13 8-22l1-4 8 14c5 9 14 18 22 24 4 3 8 8 13 10l-4-4-9-10c-8-10-14-21-20-32l-7-17-3-6c-3 4-7 7-9 12-3 7-3 17-4 26h-1c-6-1-8-7-10-12-5-12-6-32-1-46 1-4 6-15 4-19-1-3-4-5-6-7l-7-12-10-30-9-13c-3-5-7-8-10-14-1-2-2-5 0-7l2-2c2-2 9 0 11 1 6 3 12 5 17 9l8 6h4c6 1 12 0 17 2 9 3 18 7 25 12 23 14 42 35 54 59 3 4 3 8 5 12l12 26c4 8 7 16 12 23 3 4 14 6 18 8l12 4 18 12c2 2 11 7 12 10Z" />
          <path fill="#00546B" d="m58 43-7 1 6 7 4 9v-1c3-1 4-4 4-8l-2-4-5-4Z" />
        </svg>
      )
    case 'redis':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid" viewBox="0 0 256 220" role="img" aria-label="Redis logo">
          <path d="M246 169c-13.7 7-84.5 36.2-99.5 44-15.1 7.9-23.5 7.8-35.4 2.1C99.2 209.4 24 179 10.3 172.5 3.6 169.3 0 166.5 0 164v-26s98-21.3 113.9-27c15.8-5.6 21.3-5.8 34.8-.9 13.4 5 94 19.5 107.3 24.3V160c0 2.5-3 5.3-10 9" fill="#912626" />
          <path d="M246 143.2c-13.7 7.1-84.5 36.2-99.5 44-15.1 8-23.5 7.9-35.4 2.2-11.9-5.7-87.2-36.1-100.8-42.6-13.5-6.5-13.8-11-.5-16.2 13.4-5.2 88.2-34.6 104-40.3 16-5.6 21.4-5.8 34.9-1 13.4 5 83.8 33 97.1 37.9 13.3 4.9 13.8 8.9.2 16" fill="#C6302B" />
          <path d="M246 127c-13.7 7.2-84.5 36.3-99.5 44.2-15.1 7.8-23.5 7.7-35.4 2-11.9-5.6-87.2-36-100.8-42.6-6.7-3.2-10.3-6-10.3-8.5V96.2s98-21.3 113.9-27c15.8-5.7 21.3-5.9 34.8-1 13.4 5 94 19.5 107.3 24.4V118c0 2.5-3 5.4-10 9" fill="#912626" />
          <path d="M246 101.4c-13.7 7-84.5 36.2-99.5 44-15.1 7.9-23.5 7.8-35.4 2.1C99.2 141.8 24 111.4 10.3 105c-13.5-6.5-13.8-11-.5-16.1C23.2 83.5 98 54 113.8 48.5c16-5.7 21.4-6 34.9-1 13.4 5 83.8 33 97.1 37.8 13.3 5 13.8 9 .2 16" fill="#C6302B" />
          <path d="M246 83.7c-13.7 7-84.5 36.2-99.5 44-15.1 7.9-23.5 7.8-35.4 2.1C99.2 124.1 24 93.7 10.3 87.2 3.6 84 0 81.2 0 78.7v-26s98-21.3 113.9-27c15.8-5.6 21.3-5.8 34.8-.9 13.4 5 94 19.5 107.3 24.4v25.5c0 2.5-3 5.3-10 9" fill="#912626" />
          <path d="M246 58c-13.7 7-84.5 36.1-99.5 44-15.1 7.9-23.5 7.8-35.4 2C99.2 98.5 24 68 10.3 61.6c-13.5-6.5-13.8-11-.5-16.2C23.2 40.1 98 10.7 113.8 5c16-5.6 21.4-5.8 34.9-.9 13.4 5 83.8 33 97.1 37.8 13.3 4.9 13.8 9 .2 16" fill="#C6302B" />
          <path d="m159.3 32.8-22 2.2-5 11.9-8-13.2L99 31.4l19-6.9-5.8-10.5 17.8 7 16.7-5.5-4.5 10.9 17 6.4M131 90.3l-41-17 58.8-9.1-17.8 26M74 39.3c17.5 0 31.5 5.5 31.5 12.2 0 6.8-14 12.2-31.4 12.2s-31.5-5.4-31.5-12.2c0-6.7 14.1-12.2 31.5-12.2" fill="#FFF" />
          <path d="M185.3 36 220 49.8l-34.8 13.7V36" fill="#621B1C" />
          <path d="M146.8 51.2 185.3 36v27.5l-3.8 1.5-34.7-13.8" fill="#9A2928" />
        </svg>
      )
    case 'mongodb':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 120 258" role="img" aria-label="MongoDB logo">
          <path fill="#001E2B" d="M83.009 28.756C72.133 15.909 62.767 2.86 60.854.15a.488.488 0 0 0-.705 0c-1.913 2.71-11.28 15.758-22.155 28.605-93.353 118.536 14.703 198.531 14.703 198.531l.906.602c.806 12.346 2.82 30.111 2.82 30.111h8.056s2.014-17.665 2.82-30.111l.906-.702c.101 0 108.157-79.895 14.804-198.431ZM60.45 225.48s-4.834-4.115-6.143-6.223v-.2l5.84-129.076c0-.401.605-.401.605 0l5.841 129.076v.2c-1.31 2.108-6.143 6.223-6.143 6.223Z" />
        </svg>
      )
    case 'posthog':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" width="50" height="30" fill="none" viewBox="0 0 50 30" role="img" aria-label="PostHog logo">
          <path fill="#1D4AFF" d="M10.891 17.206a1 1 0 0 1-1.788 0l-.882-1.763a1 1 0 0 1 0-.894l.882-1.763a1 1 0 0 1 1.788 0l.882 1.763a1 1 0 0 1 0 .894l-.882 1.763zm0 9.997a1 1 0 0 1-1.788 0L8.22 25.44a1 1 0 0 1 0-.894l.882-1.763a1 1 0 0 1 1.788 0l.882 1.763a1 1 0 0 1 0 .894l-.882 1.763z" />
          <path fill="#F9BD2B" d="M0 23.408c0-.89 1.077-1.337 1.707-.707l4.583 4.583c.63.63.184 1.708-.707 1.708H1a1 1 0 0 1-1-1v-4.584zm0-4.828a1 1 0 0 0 .293.708l9.411 9.41a1 1 0 0 0 .707.294h5.17c.89 0 1.337-1.077.707-1.707l-14.58-14.58C1.077 12.074 0 12.52 0 13.41v5.17zm0-9.997a1 1 0 0 0 .293.707L19.7 28.7a1 1 0 0 0 .707.293h5.17c.89 0 1.337-1.078.707-1.708L1.707 2.707C1.077 2.077 0 2.523 0 3.414v5.17zm9.997 0a1 1 0 0 0 .293.707l17.994 17.995c.63.63 1.707.183 1.707-.708v-5.169a1 1 0 0 0-.293-.707L11.704 2.707c-.63-.63-1.707-.184-1.707.707v5.17zm11.704-5.876c-.63-.63-1.707-.184-1.707.707v5.17a1 1 0 0 0 .293.706l7.997 7.998c.63.63 1.707.183 1.707-.708v-5.169a1 1 0 0 0-.293-.707l-7.997-7.997z" />
          <path fill="#000" d="m42.525 23.53-9.413-9.412c-.63-.63-1.707-.184-1.707.707v13.167a1 1 0 0 0 1 1h14.58a1 1 0 0 0 1-1v-1.2c0-.552-.449-.993-.997-1.064a7.723 7.723 0 0 1-4.463-2.197zm-6.321 2.263a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z" />
          <path fill="#1D4AFF" d="M0 27.992a1 1 0 0 0 1 1h4.583c.891 0 1.337-1.078.707-1.708l-4.583-4.583c-.63-.63-1.707-.184-1.707.707v4.584zm9.997-16.995-8.29-8.29C1.077 2.077 0 2.523 0 3.414v5.17a1 1 0 0 0 .293.706l9.704 9.705v-7.998zm-8.29 1.707c-.63-.63-1.707-.184-1.707.707v5.17a1 1 0 0 0 .293.706l9.704 9.705v-7.998l-8.29-8.29z" />
          <path fill="#F54E00" d="M19.994 11.411a1 1 0 0 0-.293-.707l-7.997-7.997c-.63-.63-1.707-.184-1.707.707v5.17a1 1 0 0 0 .293.706l9.704 9.705V11.41zm-9.997 17.58h5.583c.891 0 1.337-1.077.707-1.707l-6.29-6.29v7.998zm0-17.994v7.583a1 1 0 0 0 .293.708l9.704 9.704v-7.584a1 1 0 0 0-.293-.707l-9.704-9.704z" />
        </svg>
      )
    case 'sentry':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" width="256" height="227" preserveAspectRatio="xMidYMid" viewBox="0 0 256 227" role="img" aria-label="Sentry logo">
          <path fill="#362D59" d="M148.368 12.403a23.935 23.935 0 0 0-41.003 0L73.64 70.165c52.426 26.174 87.05 78.177 90.975 136.642h-23.679c-3.918-50.113-34.061-94.41-79.238-116.448l-31.213 53.97a81.595 81.595 0 0 1 47.307 62.375h-54.38a3.895 3.895 0 0 1-3.178-5.69l15.069-25.626a55.046 55.046 0 0 0-17.221-9.738L3.167 191.277a23.269 23.269 0 0 0 8.662 31.982 23.884 23.884 0 0 0 11.583 3.075h74.471a99.432 99.432 0 0 0-41.003-88.72l11.84-20.5c35.679 24.504 55.754 66.038 52.79 109.22h63.094c2.99-65.43-29.047-127.512-84.107-162.986l23.935-41.002a3.947 3.947 0 0 1 5.382-1.384c2.716 1.486 103.993 178.208 105.89 180.258a3.895 3.895 0 0 1-3.486 5.792h-24.396c.307 6.526.307 13.035 0 19.528h24.499A23.528 23.528 0 0 0 256 202.91a23.015 23.015 0 0 0-3.178-11.685L148.368 12.403Z" />
        </svg>
      )
    case 'railway':
      return (
        <svg className={className} fill="none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Railway logo">
          <path d="M4.8 438.2A520.7 520.7 0 000 489.7h777.8c-2.7-5.3-6.4-10-10-14.7-133-171.8-204.5-157-306.9-161.3-34-1.4-57.2-2-193-2-72.7 0-151.7.2-228.6.4A621 621 0 0015 386.3h398.6v51.9H4.8zm779.1 103.5H.4c.8 13.8 2.1 27.5 4 41h723.4c32.2 0 50.3-18.3 56.1-41zM45 724.3s120 294.5 466.5 299.7c207 0 385-123 465.9-299.7H45z" fill="#000" />
          <path d="M511.5 0A512.2 512.2 0 0065.3 260.6l202.7-.2c158.4 0 164.2.6 195.2 2l19.1.6c66.7 2.3 148.7 9.4 213.2 58.2 35 26.5 85.6 85 115.7 126.5 27.9 38.5 35.9 82.8 17 125.2-17.5 39-55 62.2-100.4 62.2H16.7s4.2 18 10.6 37.8h970.6a510.4 510.4 0 0026.1-160.7A512.4 512.4 0 00511.5 0z" fill="#000" />
        </svg>
      )
    case 'gcp-logging':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" role="img" aria-label="Google Cloud Logging logo">
          <path fill="#4285F4" d="M30.7 18.6h1.2c4.3 0 7.8 3.5 7.8 7.8s-3.5 7.8-7.8 7.8H17.4v-5.1h14.5a2.7 2.7 0 1 0 0-5.4h-4.8l3.6-5.1Z" />
          <path fill="#34A853" d="M17.4 34.2h-1.6a9.6 9.6 0 0 1-2.2-19 11.4 11.4 0 0 1 19.9-4.4l-3.8 3.8a6.3 6.3 0 0 0-11.4 3.7v2.5h-2.5a4.5 4.5 0 0 0 0 8.9h1.6v4.5Z" />
          <path fill="#FBBC05" d="M13.6 15.2a9.6 9.6 0 0 1 4.7-5.9l2.6 4.5a6.2 6.2 0 0 0-2.6 4.5l-4.7-3.1Z" />
          <path fill="#EA4335" d="M33.5 10.8a11.4 11.4 0 0 1 3.1 7.8h-5.1a6.3 6.3 0 0 0-1.8-4l3.8-3.8Z" />
          <path fill="#1A73E8" d="M20 22h13v3H20v-3Zm0 6h10v3H20v-3Z" />
        </svg>
      )
    case 'convex':
      return (
        <svg className={className} viewBox="28 28 128 132" xmlns="http://www.w3.org/2000/svg" fill="none" role="img" aria-label="Convex logo">
          <path fill="#F3B01C" d="M108.092 130.021c18.166-2.018 35.293-11.698 44.723-27.854-4.466 39.961-48.162 65.218-83.83 49.711-3.286-1.425-6.115-3.796-8.056-6.844-8.016-12.586-10.65-28.601-6.865-43.135 10.817 18.668 32.81 30.111 54.028 28.122Z" />
          <path fill="#8D2676" d="M53.401 90.174c-7.364 17.017-7.682 36.94 1.345 53.336-31.77-23.902-31.423-75.052-.388-98.715 2.87-2.187 6.282-3.485 9.86-3.683 14.713-.776 29.662 4.91 40.146 15.507-21.3.212-42.046 13.857-50.963 33.555Z" />
          <path fill="#EE342F" d="M114.637 61.855C103.89 46.87 87.069 36.668 68.639 36.358c35.625-16.17 79.446 10.047 84.217 48.807.444 3.598-.139 7.267-1.734 10.512-6.656 13.518-18.998 24.002-33.42 27.882 10.567-19.599 9.263-43.544-3.065-61.704Z" />
        </svg>
      )
  }
}

function sameIntegrations(left: string[], right: string[]) {
  if (left.length !== right.length) return false

  const rightSet = new Set(right)
  return left.every((integration) => rightSet.has(integration))
}
