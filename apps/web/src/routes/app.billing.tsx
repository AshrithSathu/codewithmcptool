import { api } from '@data-mcp/backend/api'
import { createFileRoute } from '@tanstack/react-router'
import { useAction, useQuery } from 'convex/react'
import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#components/ui/card'
import { useCurrentOrg } from '#hooks/use-current-org'
import { useAnalyticsCapture } from '#lib/analytics'

export const Route = createFileRoute('/app/billing')({
  component: BillingPage,
})

type BillingPlanId = 'starter' | 'pro'

const billingPlans: Array<{
  id: BillingPlanId
  name: string
  price: string
  description: string
  features: string[]
}> = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$29/mo',
    description: 'For solo operators connecting production context to AI clients.',
    features: ['Workspace MCP access', 'Core database and cache integrations', 'Hosted checkout with Dodo Payments'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$99/mo',
    description: 'For teams that need broader observability and cloud-provider context.',
    features: ['Everything in Starter', 'Team-ready workspace billing', 'Observability and deployment integrations'],
  },
]

function BillingPage() {
  const captureAnalytics = useAnalyticsCapture()
  const { currentOrg, isLoading } = useCurrentOrg()
  const checkoutSessions = useQuery(
    api.payments.listCheckoutSessions,
    currentOrg ? { orgId: currentOrg._id } : 'skip',
  )
  const createCheckoutSession = useAction(api.payments.createCheckoutSession)
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanId | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function startCheckout(plan: BillingPlanId) {
    if (!currentOrg) return

    setSelectedPlan(plan)
    setError(null)
    captureAnalytics('billing checkout started', { plan })

    try {
      const origin = window.location.origin
      const result = await createCheckoutSession({
        orgId: currentOrg._id,
        plan,
        returnUrl: `${origin}/app/billing?checkout=success`,
        cancelUrl: `${origin}/app/billing?checkout=cancelled`,
      })

      captureAnalytics('billing checkout redirect', { plan })
      window.location.assign(result.checkoutUrl)
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : 'Unable to start checkout.')
      captureAnalytics('billing checkout failed', { plan })
    } finally {
      setSelectedPlan(null)
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading billing...</p>
  }

  if (!currentOrg) {
    return <p className="text-sm text-muted-foreground">Create a workspace before configuring billing.</p>
  }

  return (
    <section className="grid gap-8">
      <div className="grid gap-2">
        <Badge variant="secondary" className="w-fit">Dodo Payments</Badge>
        <h1 className="text-4xl font-semibold tracking-tight">Billing</h1>
        <p className="max-w-2xl text-muted-foreground">
          Choose a plan and continue through Dodo Payments checkout. Payment details are collected by Dodo, not Comie.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {billingPlans.map((plan) => (
          <Card key={plan.id} className="bg-card/70">
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardTitle>{plan.name}</CardTitle>
                  <CardDescription className="mt-2">{plan.description}</CardDescription>
                </div>
                <p className="text-2xl font-semibold tracking-tight">{plan.price}</p>
              </div>
            </CardHeader>
            <CardContent className="grid gap-5">
              <ul className="grid gap-2 text-sm text-muted-foreground">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <Check className="size-4 text-foreground/70" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Button onClick={() => void startCheckout(plan.id)} disabled={selectedPlan !== null}>
                {selectedPlan === plan.id ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Opening checkout...
                  </>
                ) : (
                  `Subscribe to ${plan.name}`
                )}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent checkout sessions</CardTitle>
          <CardDescription>Sessions created for this workspace from the Comie billing page.</CardDescription>
        </CardHeader>
        <CardContent>
          {checkoutSessions === undefined ? (
            <p className="text-sm text-muted-foreground">Loading sessions...</p>
          ) : checkoutSessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No checkout sessions yet.</p>
          ) : (
            <div className="grid gap-3">
              {checkoutSessions.map((session) => (
                <div key={session._id} className="flex flex-col gap-1 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium capitalize">{session.plan}</p>
                    <p className="text-xs text-muted-foreground">{new Date(session.createdAt).toLocaleString()}</p>
                  </div>
                  <code className="text-xs text-muted-foreground">{session.dodoSessionId}</code>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
