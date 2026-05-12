import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { ClerkProvider, useAuth } from '@clerk/react'
import { ConvexReactClient } from 'convex/react'
import { ConvexProviderWithClerk } from 'convex/react-clerk'
import { PostHogProvider } from '@posthog/react'
import './index.css'
import { getPostHogToken, isPostHogEnabled, posthogOptions } from '#lib/analytics'
import { router } from './router'

const convex = new ConvexReactClient(
  import.meta.env.VITE_CONVEX_URL
)

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

if (!clerkPublishableKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY')
}

const app = (
  <ClerkProvider
    publishableKey={clerkPublishableKey}
    signInFallbackRedirectUrl="/app"
    signUpFallbackRedirectUrl="/app"
  >
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <RouterProvider router={router} />
    </ConvexProviderWithClerk>
  </ClerkProvider>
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
