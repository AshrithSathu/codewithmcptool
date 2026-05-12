import { createFileRoute } from '@tanstack/react-router'
import { api } from '@data-mcp/backend/api'
import {
  getHeadersForAuthOption,
  getSelectedAuthOptionId,
  integrationCatalog,
  isHeaderRequiredForAuthOption,
  mcpInstallClients,
  stringifyInstallConfig,
  type IntegrationAuthSelections,
  type IntegrationCatalogItem,
  type IntegrationId,
  type McpInstallClientId,
} from '@data-mcp/shared'
import { useAction, useMutation, useQuery } from 'convex/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { ArrowRight, Check, CheckCircle2, ChevronDown, Copy, Loader2, Lock } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button } from '#components/ui/button'
import { useAnalyticsCapture } from '#lib/analytics'
import { useCurrentOrg } from '#hooks/use-current-org'
import { useSetupWizard, type SetupStep } from '#hooks/use-setup-wizard'

export const Route = createFileRoute('/app/')({
  component: SetupPage,
})

const TRUST_SIGNALS = [
  'Read-only by default',
  'Scoped permissions',
  'No code modifications',
] as const

const EXAMPLE_PROMPTS = [
  'Why are checkout requests timing out?',
  'Which deploy caused the Redis spike?',
  'Find the slowest query in Postgres.',
  'Analyze this Sentry issue.',
] as const

const PRIMARY_AUTH_HINT: Record<IntegrationId, string> = {
  postgres: 'Paste a read-only connection URL.',
  mysql: 'Paste a read-only connection URL.',
  supabase: 'Paste your Supabase connection string.',
  redis: 'Paste a read-only Redis URL (rediss:// for TLS).',
  mongodb: 'Paste a read-only MongoDB URI.',
  convex: 'Paste a deploy key from your dashboard.',
  sentry: 'Generate a read-only access token.',
  posthog: 'Use a personal access token with read scopes.',
  datadog: 'Generate a read-only API + app key pair.',
  railway: 'Paste a Railway token with read scope.',
  'gcp-logging': 'Use a short-lived OAuth access token.',
}

const CLIENT_ORDER: McpInstallClientId[] = [
  'claude-code',
  'cursor',
  'codex',
  'opencode',
  'generic',
]

function SetupPage() {
  const captureAnalytics = useAnalyticsCapture()
  const [selectedAuthOptions, setSelectedAuthOptions] = useState<IntegrationAuthSelections>({})
  const [selectedInstallClient, setSelectedInstallClient] = useState<McpInstallClientId>('claude-code')
  const [openAdvanced, setOpenAdvanced] = useState<Partial<Record<IntegrationId, boolean>>>({})
  const [hasCopied, setHasCopied] = useState(false)
  const [isStartingCheckout, setIsStartingCheckout] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const { createOrg, currentOrg, currentUser, isLoading: isOrgLoading } = useCurrentOrg()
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
  const billing = useQuery(
    api.billing.getForOrg,
    currentOrg ? { orgId: currentOrg._id } : 'skip',
  )
  const saveSelectedIntegrations = useMutation(api.onboarding.saveSelectedIntegrations)
  const issueMcpToken = useAction(api.mcpTokens.issueMcpToken)
  const createCheckoutSession = useAction(api.billing.createCheckoutSession)

  const selectedItems = useMemo(
    () => integrationCatalog.filter((entry) => selectedIntegrations.includes(entry.id)),
    [selectedIntegrations],
  )

  const mcpServerUrl = import.meta.env.VITE_MCP_SERVER_URL ?? 'https://mcp.comie.dev/mcp'
  const installConfig = stringifyInstallConfig(
    {
      serverUrl: mcpServerUrl,
      mcpToken: issuedToken ?? 'mcp_live_GENERATE_A_TOKEN_FIRST',
      selectedIntegrations,
      selectedAuthOptions,
    },
    selectedInstallClient,
  )
  const displayInstallConfig = stringifyInstallConfig(
    {
      serverUrl: mcpServerUrl,
      mcpToken: issuedToken ? 'mcp_live_REVEAL_AND_COPY_FROM_MODAL' : 'mcp_live_GENERATE_A_TOKEN_FIRST',
      selectedIntegrations,
      selectedAuthOptions,
    },
    selectedInstallClient,
  )

  useEffect(() => {
    if (!currentOrg || integrationSetups === undefined) return
    if (hydratedOrgId === currentOrg._id) return

    const persisted = integrationSetups
      .filter((setup) => setup.selected)
      .map((setup) => setup.integration)
    if (persisted.length > 0) setSelectedIntegrations(persisted)
    setHydratedOrgId(currentOrg._id)
  }, [currentOrg, hydratedOrgId, integrationSetups, setHydratedOrgId, setSelectedIntegrations])

  function handleToggleIntegration(integrationId: IntegrationId) {
    const isSelected = selectedIntegrations.includes(integrationId)
    toggleIntegration(integrationId)
    setIssuedToken(null)
    setIsSecretModalOpen(false)
    setIsSecretRevealed(false)
    captureAnalytics('integration toggled', {
      integration: integrationId,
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

  function toggleAdvanced(integrationId: IntegrationId) {
    setOpenAdvanced((current) => ({ ...current, [integrationId]: !current[integrationId] }))
  }

  async function handleContinueFromTools() {
    if (selectedIntegrations.length === 0) return

    setSetupError(null)
    setIsSavingIntegrations(true)
    try {
      const orgId = await ensureWorkspaceOrgId()
      await saveSelectedIntegrations({ orgId, integrations: selectedIntegrations })
      setStep(2)
      captureAnalytics('integrations saved', {
        integrations: selectedIntegrations,
        selected_integration_count: selectedIntegrations.length,
      })
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'Unable to continue. Please try again.')
    } finally {
      setIsSavingIntegrations(false)
    }
  }

  async function handleContinueFromAccess() {
    if (selectedIntegrations.length === 0) return

    setSetupError(null)
    setIsIssuingToken(true)
    try {
      const orgId = await ensureWorkspaceOrgId()
      const result = await issueMcpToken({
        orgId,
        name: 'Workspace MCP token',
        enabledIntegrations: selectedIntegrations,
      })
      setIssuedToken(result.token)
      setIsSecretRevealed(false)
      setStep(3)
      captureAnalytics('mcp token issued', {
        enabled_integration_count: selectedIntegrations.length,
        enabled_integrations: selectedIntegrations,
      })
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'Unable to generate token. Please try again.')
    } finally {
      setIsIssuingToken(false)
    }
  }

  async function ensureWorkspaceOrgId() {
    if (currentOrg) return currentOrg._id
    const fallbackName = currentUser?.name ? `${currentUser.name}'s workspace` : 'My workspace'
    return await createOrg({ name: fallbackName })
  }

  function goToStep(target: SetupStep) {
    if (target === 1) setStep(1)
    if (target === 2 && selectedIntegrations.length > 0) setStep(2)
    if (target === 3 && issuedToken) setStep(3)
  }

  async function handleCopyCommand() {
    if (!issuedToken) return
    await navigator.clipboard.writeText(installConfig)
    setHasCopied(true)
    const installClient = mcpInstallClients.find((entry) => entry.id === selectedInstallClient)
    captureAnalytics('install config copied', {
      install_client: selectedInstallClient,
      install_language: installClient?.language,
      install_scope: 'local',
    })
    setTimeout(() => setHasCopied(false), 1800)
  }

  async function handleUpgrade() {
    if (!currentOrg) return

    setSetupError(null)
    setIsStartingCheckout(true)
    try {
      const session = await createCheckoutSession({ orgId: currentOrg._id })
      captureAnalytics('billing checkout started', {
        plan: 'premium_unlimited',
        price_monthly_cents: 1499,
      })
      window.location.assign(session.checkoutUrl)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start checkout. Please try again.'
      setSetupError(message.includes('MERCHANT_NOT_LIVE')
        ? 'Dodo live payments are not enabled yet. Use test mode for checkout testing or enable live payments in Dodo.'
        : message)
    } finally {
      setIsStartingCheckout(false)
    }
  }

  return (
    <section className="grid gap-10">
      <OneTimeSecretDialog
        installConfig={installConfig}
        isOpen={isSecretModalOpen && Boolean(issuedToken)}
        isRevealed={isSecretRevealed}
        onOpenChange={setIsSecretModalOpen}
        onRevealChange={setIsSecretRevealed}
        token={issuedToken}
      />

      <BillingBanner
        billing={billing}
        isStartingCheckout={isStartingCheckout}
        onUpgrade={handleUpgrade}
      />

      <Stepper
        currentStep={step}
        canEnterStep2={selectedIntegrations.length > 0}
        canEnterStep3={Boolean(issuedToken)}
        onSelect={goToStep}
      />

      {step === 1 ? (
        <StepSelectTools
          selectedIntegrations={selectedIntegrations}
          onToggle={handleToggleIntegration}
          onContinue={handleContinueFromTools}
          isSaving={isSavingIntegrations}
          isPreparingWorkspace={isOrgLoading}
          error={setupError}
        />
      ) : null}

      {step === 2 ? (
        <StepGenerateAccess
          selectedItems={selectedItems}
          selectedAuthOptions={selectedAuthOptions}
          openAdvanced={openAdvanced}
          onToggleAdvanced={toggleAdvanced}
          onSelectAuthOption={handleSelectAuthOption}
          onBack={() => setStep(1)}
          onContinue={handleContinueFromAccess}
          isIssuing={isIssuingToken}
          error={setupError}
        />
      ) : null}

      {step === 3 ? (
        <StepInstall
          selectedItems={selectedItems}
          selectedClient={selectedInstallClient}
          onSelectClient={handleSelectInstallClient}
          installConfigDisplay={displayInstallConfig}
          onCopy={handleCopyCommand}
          hasCopied={hasCopied}
          canCopy={Boolean(issuedToken)}
          issuedToken={issuedToken}
          onOpenSecretModal={() => setIsSecretModalOpen(true)}
          onBack={() => setStep(2)}
        />
      ) : null}
    </section>
  )
}

type BillingPayload = {
  plan: 'free' | 'premium'
  status: 'none' | 'checkout_started' | 'active' | 'on_hold' | 'cancelled' | 'expired' | 'failed'
  requestCount: number
  freeRequestLimit: number
  remainingFreeRequests: number
  isPremium: boolean
  isFreeTrialComplete: boolean
  priceMonthlyCents: number
  currency: 'USD'
}

function BillingBanner({
  billing,
  isStartingCheckout,
  onUpgrade,
}: {
  billing: BillingPayload | undefined
  isStartingCheckout: boolean
  onUpgrade: () => void
}) {
  if (!billing) {
    return (
      <div className="rounded-2xl border border-border/60 bg-card/30 p-5 text-sm text-muted-foreground">
        Loading billing status…
      </div>
    )
  }

  const usedLabel = `${billing.requestCount}/${billing.freeRequestLimit} free MCP requests used`
  const priceLabel = `$${(billing.priceMonthlyCents / 100).toFixed(2)}/month`

  return (
    <section className={`rounded-2xl border p-5 ${billing.isFreeTrialComplete
      ? 'border-amber-300/40 bg-amber-300/10'
      : billing.isPremium
        ? 'border-emerald-300/40 bg-emerald-300/10'
        : 'border-border/60 bg-card/40'
    }`}>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="grid gap-1.5">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Billing
          </p>
          <h2 className="text-xl font-semibold tracking-tight">
            {billing.isPremium
              ? 'Premium unlimited is active'
              : billing.isFreeTrialComplete
                ? 'Your free trial is done'
                : 'Free trial by usage'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {billing.isPremium
              ? 'Unlimited MCP access is enabled for this workspace.'
              : billing.isFreeTrialComplete
                ? `Upgrade to the ${priceLabel} unlimited plan to keep using MCP requests.`
                : `${usedLabel}. Upgrade anytime for unlimited access at ${priceLabel}.`}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {!billing.isPremium ? (
            <Button onClick={onUpgrade} disabled={isStartingCheckout}>
              {isStartingCheckout ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Opening checkout…
                </>
              ) : (
                <>
                  Upgrade to unlimited <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          ) : null}
          <span className="rounded-full border border-border/60 px-3 py-1 text-xs text-muted-foreground">
            {billing.isPremium ? 'Unlimited' : usedLabel}
          </span>
        </div>
      </div>
    </section>
  )
}

function Stepper({
  currentStep,
  canEnterStep2,
  canEnterStep3,
  onSelect,
}: {
  currentStep: SetupStep
  canEnterStep2: boolean
  canEnterStep3: boolean
  onSelect: (step: SetupStep) => void
}) {
  const items: Array<{
    id: SetupStep
    label: string
    description: string
    enabled: boolean
    lockedReason?: string
  }> = [
    { id: 1, label: 'Select tools', description: 'Pick your stack', enabled: true },
    {
      id: 2,
      label: 'Generate access',
      description: 'Create read-only tokens',
      enabled: canEnterStep2,
      lockedReason: 'Select tools first',
    },
    {
      id: 3,
      label: 'Install',
      description: 'Drop into your AI',
      enabled: canEnterStep3,
      lockedReason: 'Generate access',
    },
  ]

  return (
    <nav
      aria-label="Onboarding progress"
      className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]"
    >
      {items.map((item, index) => {
        const active = currentStep === item.id
        const passed = currentStep > item.id
        const locked = !item.enabled
        return (
          <div key={item.id} className="contents">
            <button
              type="button"
              aria-disabled={locked}
              onClick={() => {
                if (!locked) onSelect(item.id)
              }}
              className={`group relative flex w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left transition ${
                active
                  ? 'border-foreground/50 bg-foreground/[0.04] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_10px_30px_-18px_rgba(255,255,255,0.18)]'
                  : passed
                    ? 'border-border/70 bg-card/40 text-foreground hover:border-foreground/30'
                    : 'border-border/50 bg-card/20 text-muted-foreground/80 hover:border-foreground/20'
              } ${locked ? 'cursor-help opacity-60' : 'cursor-pointer'}`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-medium tabular-nums ${
                  active
                    ? 'border-foreground/60 bg-foreground text-background'
                    : passed
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border/70 text-muted-foreground'
                }`}
              >
                {passed ? <Check className="size-4" /> : item.id}
              </span>
              <span className="grid gap-0.5">
                <span
                  className={`text-[10px] uppercase tracking-[0.18em] ${
                    active ? 'text-foreground/80' : 'text-muted-foreground'
                  }`}
                >
                  Step {item.id}
                </span>
                <span className="text-base font-medium tracking-tight text-foreground">
                  {item.label}
                </span>
                <span className="text-[11px] text-muted-foreground">{item.description}</span>
              </span>

              {locked && item.lockedReason ? (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-border/70 bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {item.lockedReason}
                </span>
              ) : null}
            </button>
            {index < items.length - 1 ? (
              <span
                className="hidden items-center justify-center sm:flex"
                aria-hidden
              >
                <span className="h-px w-6 bg-border/50" />
              </span>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}

function StepSelectTools({
  selectedIntegrations,
  onToggle,
  onContinue,
  isSaving,
  isPreparingWorkspace,
  error,
}: {
  selectedIntegrations: IntegrationId[]
  onToggle: (id: IntegrationId) => void
  onContinue: () => void
  isSaving: boolean
  isPreparingWorkspace: boolean
  error: string | null
}) {
  const canContinue = selectedIntegrations.length > 0

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Select your stack</h1>
        <p className="text-sm text-muted-foreground">
          Choose the tools your AI should understand.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {integrationCatalog.map((integration) => {
          const checked = selectedIntegrations.includes(integration.id)

          return (
            <button
              key={integration.id}
              type="button"
              aria-pressed={checked}
              onClick={() => onToggle(integration.id)}
              className={`group relative flex flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-all ${
                checked
                  ? 'border-foreground/40 shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_8px_30px_-12px_rgba(255,255,255,0.12)]'
                  : 'border-border/60 hover:border-foreground/30 hover:bg-card/80'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <ProviderLogo integration={integration.id} size="md" />
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition ${
                    checked
                      ? 'border-foreground/60 bg-foreground text-background'
                      : 'border-border/70 bg-transparent'
                  }`}
                >
                  {checked ? <Check className="size-3" /> : null}
                </span>
              </div>
              <div className="grid gap-1">
                <p className="text-sm font-medium">{integration.name}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {integration.description}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      <TrustRow />

      <div className="flex items-center justify-end pt-2">
        <div className="grid justify-items-end gap-2">
          {error ? <p className="max-w-md text-right text-sm text-destructive">{error}</p> : null}
          <Button disabled={!canContinue || isSaving || isPreparingWorkspace} onClick={onContinue} size="lg">
          {isPreparingWorkspace ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Preparing workspace…
            </>
          ) : isSaving ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              Continue <ArrowRight className="size-4" />
            </>
          )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function TrustRow() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-foreground">
      {TRUST_SIGNALS.map((label) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <Check className="size-3 text-foreground" />
          {label}
        </span>
      ))}
    </div>
  )
}

function StepGenerateAccess({
  selectedItems,
  selectedAuthOptions,
  openAdvanced,
  onToggleAdvanced,
  onSelectAuthOption,
  onBack,
  onContinue,
  isIssuing,
  error,
}: {
  selectedItems: IntegrationCatalogItem[]
  selectedAuthOptions: IntegrationAuthSelections
  openAdvanced: Partial<Record<IntegrationId, boolean>>
  onToggleAdvanced: (id: IntegrationId) => void
  onSelectAuthOption: (id: IntegrationId, authOptionId: string) => void
  onBack: () => void
  onContinue: () => void
  isIssuing: boolean
  error: string | null
}) {
  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Generate read-only access</h1>
        <p className="text-sm text-muted-foreground">
          Create scoped tokens for your selected providers.
        </p>
      </header>

      {selectedItems.length === 0 ? (
        <div className="rounded-xl border border-border/60 bg-card/40 p-6 text-sm text-muted-foreground">
          Pick at least one tool first.
        </div>
      ) : (
        <div className="grid gap-3">
          {selectedItems.map((integration) => (
            <AccessCard
              key={integration.id}
              integration={integration}
              selectedAuthOptionId={getSelectedAuthOptionId(integration, selectedAuthOptions)}
              isAdvancedOpen={Boolean(openAdvanced[integration.id])}
              onToggleAdvanced={() => onToggleAdvanced(integration.id)}
              onSelectAuthOption={(optionId) => onSelectAuthOption(integration.id, optionId)}
            />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border/60 pt-5">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <div className="grid justify-items-end gap-2">
          {error ? <p className="max-w-md text-right text-sm text-destructive">{error}</p> : null}
          <Button
            size="lg"
            disabled={selectedItems.length === 0 || isIssuing}
            onClick={onContinue}
          >
            {isIssuing ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Issuing token…
              </>
            ) : (
              <>
                Generate token <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function AccessCard({
  integration,
  selectedAuthOptionId,
  isAdvancedOpen,
  onToggleAdvanced,
  onSelectAuthOption,
}: {
  integration: IntegrationCatalogItem
  selectedAuthOptionId: string | undefined
  isAdvancedOpen: boolean
  onToggleAdvanced: () => void
  onSelectAuthOption: (authOptionId: string) => void
}) {
  const visibleHeaders = getHeadersForAuthOption(integration, selectedAuthOptionId)
  const requiredHeaders = visibleHeaders.filter((header) =>
    isHeaderRequiredForAuthOption(header, selectedAuthOptionId),
  )
  const advancedHeaders = visibleHeaders.filter(
    (header) => !isHeaderRequiredForAuthOption(header, selectedAuthOptionId),
  )
  const hasAuthOptions = (integration.authOptions?.length ?? 0) > 1
  const showAdvancedToggle = advancedHeaders.length > 0 || hasAuthOptions

  return (
    <div className="rounded-xl border border-border/60 bg-card/40 p-5">
      <div className="flex items-start gap-4">
        <ProviderLogo integration={integration.id} size="sm" />
        <div className="flex-1 grid gap-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{integration.name}</p>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              <Lock className="size-3" /> Read-only
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{PRIMARY_AUTH_HINT[integration.id]}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-2">
        {requiredHeaders.length > 0 ? (
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Required headers
          </p>
        ) : null}
        <div className="grid gap-1.5">
          {requiredHeaders.map((header) => (
            <div
              key={header.name}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border/50 bg-background/60 px-3 py-2"
            >
              <code className="font-mono text-[12px] font-medium text-foreground">{header.name}</code>
              {header.secret ? (
                <span className="rounded-md border border-border/50 px-1.5 py-px text-[10px] uppercase tracking-wider text-muted-foreground">
                  secret
                </span>
              ) : null}
              <span className="ml-auto text-[10px] text-muted-foreground">
                pasted locally
              </span>
            </div>
          ))}
        </div>
      </div>

      {showAdvancedToggle ? (
        <div className="mt-4 border-t border-border/50 pt-4">
          <button
            type="button"
            onClick={onToggleAdvanced}
            aria-expanded={isAdvancedOpen}
            className="flex w-full items-center justify-between text-xs text-muted-foreground transition hover:text-foreground"
          >
            <span>Advanced settings</span>
            <ChevronDown
              className={`size-3.5 transition-transform ${isAdvancedOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isAdvancedOpen ? (
            <div className="mt-4 grid gap-4">
              {hasAuthOptions ? (
                <div className="grid gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    Auth method
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {integration.authOptions?.map((option) => {
                      const selected = option.id === selectedAuthOptionId
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onSelectAuthOption(option.id)}
                          className={`rounded-lg border px-3 py-2 text-left transition ${
                            selected
                              ? 'border-foreground/40 bg-foreground/5'
                              : 'border-border/50 hover:border-foreground/30'
                          }`}
                        >
                          <p className="text-xs font-medium">{option.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {option.description}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              {advancedHeaders.length > 0 ? (
                <div className="grid gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    Optional headers
                  </p>
                  <div className="grid gap-1.5">
                    {advancedHeaders.map((header) => (
                      <div
                        key={header.name}
                        className="rounded-lg border border-border/50 bg-background/60 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="font-mono text-[11px] text-foreground/80">
                            {header.name}
                          </code>
                          {header.secret ? (
                            <span className="rounded-md border border-border/50 px-1.5 py-px text-[10px] uppercase tracking-wider text-muted-foreground">
                              secret
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {header.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function StepInstall({
  selectedItems,
  selectedClient,
  onSelectClient,
  installConfigDisplay,
  onCopy,
  hasCopied,
  canCopy,
  issuedToken,
  onOpenSecretModal,
  onBack,
}: {
  selectedItems: IntegrationCatalogItem[]
  selectedClient: McpInstallClientId
  onSelectClient: (client: McpInstallClientId) => void
  installConfigDisplay: string
  onCopy: () => void
  hasCopied: boolean
  canCopy: boolean
  issuedToken: string | null
  onOpenSecretModal: () => void
  onBack: () => void
}) {
  const clients = CLIENT_ORDER.map((id) => mcpInstallClients.find((entry) => entry.id === id)).filter(
    (entry): entry is (typeof mcpInstallClients)[number] => Boolean(entry),
  )
  const selectedClientInfo = clients.find((entry) => entry.id === selectedClient) ?? clients[0]

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Choose your AI environment</h1>
        <p className="text-sm text-muted-foreground">
          One install. Works across your AI workflow.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {clients.map((client) => {
          const selected = client.id === selectedClient
          return (
            <button
              key={client.id}
              type="button"
              onClick={() => onSelectClient(client.id)}
              className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition ${
                selected
                  ? 'border-foreground/40 bg-foreground/5'
                  : 'border-border/60 hover:border-foreground/30 hover:bg-card/60'
              }`}
            >
              <ClientGlyph client={client.id} />
              <p className="text-sm font-medium">{client.name}</p>
              <p className="text-[11px] text-muted-foreground">{client.language.toUpperCase()}</p>
            </button>
          )
        })}
      </div>

      <div className="grid gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Install globally</h2>
            <p className="text-xs text-muted-foreground">
              {selectedClientInfo.scopePaths.local}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={!canCopy}
            onClick={onCopy}
          >
            {hasCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {hasCopied ? 'Copied' : 'Copy'}
          </Button>
        </div>

        <TerminalBlock content={installConfigDisplay} language={selectedClientInfo.language} />

        <p className="flex flex-wrap items-center gap-2 text-base text-foreground">
          Replace the
          <span className="inline-flex items-center rounded-[3px] bg-amber-100 px-1 py-px font-mono text-[12px] text-amber-900 underline decoration-amber-500/70 decoration-dotted underline-offset-[3px]">
            highlighted
          </span>
          values locally, then paste into your terminal or config file.
        </p>
      </div>

      {issuedToken ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Token ready</p>
            <p className="text-xs text-muted-foreground">
              The full token is shown once. Reveal it now and store it locally.
            </p>
          </div>
          <Button variant="outline" onClick={onOpenSecretModal}>
            Reveal token
          </Button>
        </div>
      ) : null}

      <PromptSuggestions selectedCount={selectedItems.length} />

      <div className="flex items-center justify-between border-t border-border/60 pt-5">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <span className="inline-flex items-center gap-2 text-base text-foreground">
          <CheckCircle2 className="size-5 text-emerald-500" aria-hidden />
          Done. Drop into your terminal whenever you’re ready.
        </span>
      </div>
    </div>
  )
}

const PLACEHOLDER_REGEX =
  /(mcp_live_[A-Z_]+|ya29\.\.\.|[a-z][a-z0-9_]*_\.\.\.|\.\.\.|\bbase64-service-account-json\b|\bmy-gcp-project\b|\b(?:project|environment|service)-(?:token|id)\b|\byour-[a-z0-9][a-z0-9-]*(?:[.-][a-z0-9-]+)*(?:\|\.\.\.)?|\b(?:PASSWORD|HOST|DB|PROJECT)\b|\breadonly_user\b|\bcluster\.mongodb\.net\b|\b(?:db|redis)\.example\.com\b)/g

function highlightLine(line: string): ReactNode[] {
  const parts: ReactNode[] = []
  let lastIndex = 0
  let key = 0

  for (const match of line.matchAll(PLACEHOLDER_REGEX)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      parts.push(<Fragment key={key++}>{line.slice(lastIndex, start)}</Fragment>)
    }
    parts.push(
      <mark
        key={key++}
        className="rounded-[3px] bg-amber-100 px-0.5 text-amber-900 underline decoration-amber-500/70 decoration-dotted underline-offset-[3px]"
      >
        {match[0]}
      </mark>,
    )
    lastIndex = start + match[0].length
  }
  if (lastIndex < line.length) {
    parts.push(<Fragment key={key}>{line.slice(lastIndex)}</Fragment>)
  }

  return parts
}

function TerminalBlock({ content, language }: { content: string; language: 'bash' | 'json' | 'toml' }) {
  const lines = content.split('\n')

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-[0_1px_0_0_rgba(0,0,0,0.04)]">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-2">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-zinc-300" />
          <span className="size-2 rounded-full bg-zinc-300" />
          <span className="size-2 rounded-full bg-zinc-300" />
        </div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{language}</p>
      </div>
      <pre className="max-h-[480px] overflow-auto p-5 font-mono text-[12px] leading-relaxed text-zinc-900">
        <code>
          {lines.map((line, index) => (
            <Fragment key={index}>
              {highlightLine(line)}
              {index < lines.length - 1 ? '\n' : null}
            </Fragment>
          ))}
          <span className="terminal-cursor inline-block text-zinc-500" aria-hidden />
        </code>
      </pre>
    </div>
  )
}

function PromptSuggestions({ selectedCount }: { selectedCount: number }) {
  if (selectedCount === 0) return null

  return (
    <div className="grid gap-2 rounded-xl border border-border/60 bg-card/30 p-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        Try asking your AI
      </p>
      <ul className="grid gap-1.5">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <li
            key={prompt}
            className="font-mono text-[12px] text-muted-foreground"
          >
            <span className="text-foreground/70">&gt;</span> {prompt}
          </li>
        ))}
      </ul>
    </div>
  )
}

const CLIENT_INITIALS: Record<McpInstallClientId, string> = {
  'claude-code': 'CC',
  cursor: 'C',
  codex: 'CX',
  opencode: 'OC',
  generic: 'M',
}

function ClientGlyph({
  client,
  size = 'md',
}: {
  client: McpInstallClientId
  size?: 'sm' | 'md'
}) {
  const [hasImage, setHasImage] = useState(true)
  const sizeClass = size === 'sm' ? 'size-4' : 'size-7'
  const containerClass =
    size === 'sm'
      ? 'inline-flex size-4 items-center justify-center'
      : 'flex size-7 items-center justify-center rounded-md border border-border/60 bg-background/60 font-mono text-[10px] tracking-tight text-foreground/80'

  if (hasImage && client !== 'generic') {
    return (
      <span className={containerClass}>
        <img
          src={`/clients/${client}.png`}
          alt=""
          aria-hidden
          className={`${sizeClass} object-contain opacity-90`}
          onError={() => setHasImage(false)}
        />
      </span>
    )
  }

  return <span className={containerClass}>{CLIENT_INITIALS[client]}</span>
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

  const maskedToken = '•'.repeat(Math.min(token.length, 48))

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 gap-5 rounded-2xl border border-border/70 bg-card p-6 shadow-2xl">
          <div className="grid gap-1">
            <DialogPrimitive.Title className="text-xl font-semibold tracking-tight">
              One-time secret
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-xs text-muted-foreground">
              Shown once. Copy it now and store it locally — only a hash is kept.
            </DialogPrimitive.Description>
          </div>

          <div className="grid gap-3 rounded-xl border border-border/60 bg-background/60 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Workspace token
            </p>
            <div className="rounded-lg border border-border/50 bg-card/40 p-3 font-mono text-xs break-all">
              {isRevealed ? token : maskedToken}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onRevealChange(!isRevealed)
                  captureAnalytics(isRevealed ? 'mcp token hidden' : 'mcp token revealed')
                }}
              >
                {isRevealed ? 'Hide' : 'Reveal'}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(token)
                  captureAnalytics('mcp token copied')
                }}
              >
                <Copy className="size-3.5" /> Copy token
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(installConfig)
                  captureAnalytics('one-time install config copied')
                }}
              >
                Copy full config
              </Button>
            </div>
          </div>

          <div className="flex justify-end">
            <DialogPrimitive.Close asChild>
              <Button variant="ghost">Close</Button>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function ProviderLogo({ integration, size }: { integration: IntegrationId; size: 'sm' | 'md' | 'lg' }) {
  const sizeClass =
    size === 'lg' ? 'size-12 rounded-xl' : size === 'md' ? 'size-10 rounded-lg' : 'size-8 rounded-lg'
  const iconSizeClass = size === 'lg' ? 'size-7' : size === 'md' ? 'size-6' : 'size-5'

  return (
    <span
      className={`flex shrink-0 items-center justify-center border border-border/60 bg-white shadow-[0_1px_0_0_rgba(0,0,0,0.04)] ${sizeClass}`}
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
  supabase: 'Supabase',
  datadog: 'Datadog',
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
    case 'supabase':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 113" role="img" aria-label="Supabase logo">
          <linearGradient id="supabase-a" gradientUnits="userSpaceOnUse" x1="53.974" x2="94.163" y1="54.974" y2="71.829">
            <stop offset="0" stopColor="#249361" />
            <stop offset="1" stopColor="#3ECF8E" />
          </linearGradient>
          <linearGradient id="supabase-b" gradientUnits="userSpaceOnUse" x1="36.156" x2="54.484" y1="30.578" y2="65.081">
            <stop offset="0" />
            <stop offset="1" stopOpacity="0" />
          </linearGradient>
          <path fill="url(#supabase-a)" d="M63.708 110.284c-2.86 3.601-8.658 1.628-8.727-2.97l-1.007-67.251h45.22c8.19 0 12.758 9.46 7.665 15.874z" />
          <path fill="url(#supabase-b)" fillOpacity=".2" d="M63.708 110.284c-2.86 3.601-8.658 1.628-8.727-2.97l-1.007-67.251h45.22c8.19 0 12.758 9.46 7.665 15.874z" />
          <path fill="#3ECF8E" d="M45.317 2.071c2.86-3.601 8.657-1.628 8.726 2.97l.442 67.251H9.83c-8.19 0-12.759-9.46-7.665-15.875z" />
        </svg>
      )
    case 'datadog':
      return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="Datadog logo">
          <path fill="#632CA6" d="M218.6 173.2 207 165l-12.5 21.2-15.5-4.4-12.6 11.4-1.1 9.3 47.7-9-1.5-7.1 6.6-1.4-13.7 28.5 18.2-2.6 5.2-9 22.8-3.7-19.7-44.9-12.3 19.5z" />
          <path fill="#632CA6" d="m223.2 121.7 14.2 9.4c.1-3.6.7-7 .9-10.6.4-7-1-8-2.4-10.4-1.5-2.4-9-7.5-13.5-9.5-9.7-4.4-13.5-3.7-18.2-2.4-2.6.7-5.4 1.7-9.6 4.6 1.7 1.5 2.7 2.5 4 5.4 1.4 3.5.4 6.4-1.6 9.4-1.7 3-5.5 5.6-9.5 6.7l16.4 1.6c-2.5 4.5-6 9.6-7.7 11.7-2.6 3.3-15 11-25.7 9.4-10.7-1.6-14.8-7-18.5-13.6 0 0-2.4 5.1-1 6.8 1.4 1.7 4.7 8 9.4 11.4 5.5 4 12.5 4.4 17.7 4.6-9.4 4-21.1 6.8-32 1.8-9-4.1-13.4-13.4-15-21.2-1-2-1.6-3.9-1.5-7.4-9.3 5.7-17.8 11-22.9 9.7l-1.3-2c-.4-.8-.6-1.4-.6-2 0-3.4 13.6-13.7 15.7-23.7 0 0-13.3 2.4-19 0-5.6-2.3-12-13.6-13.5-22.7-1.6-9.6 4.5-23.1 4.5-23.1S33.2 50.3 28.7 53.7c-4.5 3.4-13.5 18.6-13 28.7.5 10 5.4 13.7 7 16-3 1.3-12.2 4.2-15 6.6-2.6 2.4-7.7 7.2-7.4 13.5l3 .8c-1.4 2.6-1.7 4.5-1.7 7.7 0 7 5.5 14.4 8.4 17.8 9.5 11 35.4 19.7 56.2 24.2 23.5 5 53 4 76.4 5.6 8.7.4 17.6 3.4 26.5 6.7l3.6 4.2-2 3.4 33-3.5 12-21.2-15-9c0-15.5 1.7-31.5 5-39.8.7-2 1-3.6 1-5.3.6-.4 4.3-2.4 6.8-3-2-.7-3.7-1.5-3.7-1.5z" />
          <path fill="#FFF" d="M108.5 156c-1.4 0-2.7-.7-3.4-2.7l-1-3-7.6-2-1 .8.5 5.5-2.5 1.5-1.4-3.7c-2.5 1-5 2-7.7 2-3.4 0-6-1-7.4-3-2.6-3.7-1.7-9 1.6-15.4l1.6 1c-1 4-1.7 9 .7 12.5 1 1.5 2.6 2.5 5 2.5 4 0 8.6-2 14.4-5.5l3.7-2.5c2.6-1.5 4.5-3.6 5.6-6.4l1.5-3.4c-.8 1-2 1.5-3.7 2-2.4 1-5 0-7-2.6L92 130.6c1 0 2 0 3.4-1.5 2.5-2.5 4-5 4-5l-2.4-2.5c-.8-1-1.6-2.4-1.6-4 0-1.4.6-2.4 2-2.4 1 0 2 .5 3 2 1.5 1.5 3 4.4 4.5 5 1 .5 2.4 1 3.4 1l4-2c-1.5-2.4-3.5-3.4-5.6-3.4-1.4 0-2.7.5-3.7 1l-2.4-3 6.5-3.4 1 4c2.4-1 5-2.4 7.4-3l-2.4-3.6 6.5-3 .5 5c2.4 0 4.4 0 6.5.6l-1.4-4.5 7-2-1 5c2.7 1 5.6 2.5 8 5l-3 4c-1.5-1.4-2.5-3-4.4-4l-2.6-1.4c0 8 .6 22.7-3.4 28.7-3 4.4-7.4 7.7-13.6 7.7l-3.7-.6 1.5 5h-1l-1 3.5z" />
          <path fill="#632CA6" d="M133.6 132c-1 .7-2 .8-3.4.8-1.7 0-3-.5-3.5-1.4l-3-3.7-1.5 5.5h-3l1-3.6c-2 0-4.5 1-7 2.4l3.5 7.7c2 4 6.4 6.6 11.5 6.6 5 0 8-1.5 10-3z" />
          <path fill="#FFF" d="M62.4 71c-1 0-1.6-.4-2-1l-1.6 1.5-3-1.4 6.6-7c0-1 1.4-3 3.6-3.4l-1.6-2 6.7-3.4-2 4 7.6-3-1 4 6.6 1-1.6 4 8.7 1.4-2.5 4 9.6 1.4-3 4 9 5-3.4 3.4 6 8.6-7 4 5.5 5L102 90l-3 .5L91 84l-3 1L84 92l-2.5-.5-1.5-1.5h-7l-7.5 5.5-2.5-.5z" />
        </svg>
      )
  }
}
