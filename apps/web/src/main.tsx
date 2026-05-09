import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { AuthKitProvider, useAuth } from '@workos-inc/authkit-react'
import { ConvexReactClient } from 'convex/react'
import { ConvexProviderWithAuthKit } from '@convex-dev/workos'
import { PostHogProvider } from '@posthog/react'
import './index.css'
import { getPostHogToken, isPostHogEnabled, posthogOptions } from '#lib/analytics'
import { router } from './router'

const convex = new ConvexReactClient(
  import.meta.env.VITE_CONVEX_URL
)

const app = (
  <AuthKitProvider
    clientId={import.meta.env.VITE_WORKOS_CLIENT_ID ?? ''}
    redirectUri={
      import.meta.env.VITE_WORKOS_REDIRECT_URI ??
      `${window.location.origin}/callback`
    }
  >
    <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
      <RouterProvider router={router} />
    </ConvexProviderWithAuthKit>
  </AuthKitProvider>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPostHogEnabled() ? (
      <PostHogProvider apiKey={getPostHogToken()} options={posthogOptions}>
        {app}
      </PostHogProvider>
    ) : app}
  </StrictMode>,
)
