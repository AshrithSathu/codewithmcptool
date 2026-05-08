import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/app/team')({
  beforeLoad: () => {
    throw redirect({ to: '/app' })
  },
})
