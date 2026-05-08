import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/callback')({
  beforeLoad: () => {
    throw redirect({ to: '/app/onboarding' })
  },
})
