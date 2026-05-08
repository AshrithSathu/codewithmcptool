import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/app/install')({
  beforeLoad: () => {
    throw redirect({ to: '/app' })
  },
})
