import { createRouter } from '@tanstack/react-router'
import type { useAuth } from '@workos-inc/authkit-react'
import { routeTree } from './routeTree.gen'

export type AuthKitState = ReturnType<typeof useAuth>

export const router = createRouter({
  routeTree,
  context: {
    auth: undefined as unknown as AuthKitState,
  },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
