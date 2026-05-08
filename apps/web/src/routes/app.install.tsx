import { Link, createFileRoute } from '@tanstack/react-router'
import { api } from '@data-mcp/backend/api'
import { integrationCatalog, stringifyInstallConfig, type IntegrationId } from '@data-mcp/shared'
import { Copy } from 'lucide-react'
import { useAction, useQuery } from 'convex/react'
import { useState } from 'react'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { Separator } from '#components/ui/separator'
import { useCurrentOrg } from '#hooks/use-current-org'

export const Route = createFileRoute('/app/install')({
  component: InstallPage,
})

function InstallPage() {
  const { currentOrg, isLoading } = useCurrentOrg()
  const [issuedToken, setIssuedToken] = useState<string | null>(null)
  const [isIssuingToken, setIsIssuingToken] = useState(false)
  const integrationSetups = useQuery(
    api.onboarding.getIntegrationSetups,
    currentOrg ? { orgId: currentOrg._id } : 'skip',
  )
  const mcpTokens = useQuery(api.mcpTokens.listForOrg, currentOrg ? { orgId: currentOrg._id } : 'skip')
  const issueMcpToken = useAction(api.mcpTokens.issueMcpToken)
  const selectedIntegrations: IntegrationId[] =
    integrationSetups?.filter((setup) => setup.selected).map((setup) => setup.integration) ?? []
  const isConfigLoading = Boolean(currentOrg) && integrationSetups === undefined
  const mcpServerUrl =
    import.meta.env.VITE_MCP_SERVER_URL ?? 'https://data-mcp-server-production.up.railway.app/mcp'
  const installConfig = stringifyInstallConfig({
    serverUrl: mcpServerUrl,
    mcpToken: issuedToken ?? 'mcp_live_GENERATE_A_TOKEN_BELOW',
    selectedIntegrations,
  })
  const selectedItems = integrationCatalog.filter((integration) =>
    selectedIntegrations.includes(integration.id),
  )

  async function handleIssueToken() {
    if (!currentOrg || selectedIntegrations.length === 0) return

    setIsIssuingToken(true)
    try {
      const result = await issueMcpToken({
        orgId: currentOrg._id,
        name: 'Default MCP token',
        enabledIntegrations: selectedIntegrations,
      })
      setIssuedToken(result.token)
    } finally {
      setIsIssuingToken(false)
    }
  }

  return (
    <section className="grid gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Step 2</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Install config</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          This config is designed for local MCP clients. Replace placeholders on your machine;
          third-party API keys never need to be entered into this SaaS.
        </p>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>MCP client JSON</CardTitle>
              <CardDescription>Paste into Claude, Cursor, OpenCode, or another MCP client.</CardDescription>
            </div>
            <Button
              disabled={!issuedToken || selectedIntegrations.length === 0}
              variant="outline"
              size="sm"
              onClick={() => navigator.clipboard.writeText(installConfig)}
            >
              <Copy className="size-4" /> Copy
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading || isConfigLoading ? (
              <div className="rounded-2xl border bg-muted/40 p-5 text-sm text-muted-foreground">
                Loading workspace configuration...
              </div>
            ) : !currentOrg ? (
              <div className="rounded-2xl border bg-muted/40 p-5">
                <p className="font-medium">Create a workspace first.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Install config is generated from organization-scoped onboarding metadata.
                </p>
                <Button asChild className="mt-4">
                  <Link to="/app/onboarding">Create workspace</Link>
                </Button>
              </div>
            ) : selectedIntegrations.length > 0 ? (
              <div className="grid gap-4">
                <div className="rounded-2xl border bg-muted/40 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Workspace bearer token</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Tokens are unique per workspace and provider selection. Convex stores only a hash; the full token is shown once.
                      </p>
                      {mcpTokens && mcpTokens.length > 0 && !issuedToken ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          Existing token prefix: {mcpTokens[0]?.tokenPrefix}. Generate a new token if you need the full value again.
                        </p>
                      ) : null}
                    </div>
                    <Button disabled={isIssuingToken} onClick={handleIssueToken}>
                      {isIssuingToken ? 'Generating...' : issuedToken ? 'Regenerate token' : 'Generate token'}
                    </Button>
                  </div>
                  {issuedToken ? (
                    <div className="mt-4 rounded-xl border bg-background p-3 font-mono text-xs break-all">
                      {issuedToken}
                    </div>
                  ) : null}
                </div>
                <pre className="overflow-x-auto rounded-2xl bg-zinc-950 p-5 text-sm text-zinc-100">
                  <code>{installConfig}</code>
                </pre>
              </div>
            ) : (
              <div className="rounded-2xl border bg-muted/40 p-5">
                <p className="font-medium">No integrations selected yet.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose integrations first so the generated config includes the right local headers.
                </p>
                <Button asChild className="mt-4">
                  <Link to="/app/onboarding">Choose integrations</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="grid gap-4">
          {selectedItems.map((integration) => (
            <Card key={integration.id}>
              <CardHeader>
                <CardTitle>{integration.name} setup</CardTitle>
                <CardDescription>
                  Required local headers for this integration.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="flex flex-wrap gap-2">
                  {integration.headers.map((header) => (
                    <Badge key={header.name} variant={header.required ? 'default' : 'secondary'}>
                      {header.name}
                    </Badge>
                  ))}
                </div>
                <Separator />
                <ol className="grid gap-2 text-sm text-muted-foreground">
                  {integration.setupSteps.map((step, index) => (
                    <li key={step} className="flex gap-2">
                      <span className="text-foreground">{index + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
