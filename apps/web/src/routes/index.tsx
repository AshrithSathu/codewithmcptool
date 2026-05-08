import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Database, KeyRound, ShieldCheck } from 'lucide-react'
import { Button } from '#components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '#components/ui/card'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  return (
    <main className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-24">
      <section className="flex flex-col justify-center">
        <div className="mb-5 inline-flex w-fit rounded-full border border-border bg-muted px-3 py-1 text-sm text-muted-foreground">
          Header-only credentials. Customer secrets stay local.
        </div>
        <h1 className="max-w-3xl text-5xl font-semibold tracking-tight text-balance md:text-7xl">
          Connect your data tools to AI without storing customer keys.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
          Build org-scoped MCP install configs for Postgres, Redis, MongoDB, Convex, PostHog,
          DataFast, and Sentry. The SaaS stores onboarding state and MCP token metadata only.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/login">
              Start setup <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/app/install">Preview install config</Link>
          </Button>
        </div>
      </section>
      <section className="grid gap-4">
        {[
          {
            icon: ShieldCheck,
            title: 'WorkOS teams',
            description: 'Organizations, roles, and email invitations are handled by AuthKit.',
          },
          {
            icon: Database,
            title: 'Convex metadata',
            description: 'Store users, orgs, onboarding status, selected integrations, and token hashes.',
          },
          {
            icon: KeyRound,
            title: 'Local secrets',
            description: 'Generated config sends third-party keys through MCP headers at runtime only.',
          },
        ].map((item) => (
          <Card key={item.title} className="bg-card/80">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="rounded-xl bg-muted p-3">
                <item.icon className="size-5" />
              </div>
              <div>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </div>
            </CardHeader>
          </Card>
        ))}
      </section>
    </main>
  )
}
