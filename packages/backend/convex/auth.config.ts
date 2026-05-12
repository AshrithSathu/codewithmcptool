import type { AuthConfig } from "convex/server";

const clerkIssuerDomain = process.env.CLERK_JWT_ISSUER_DOMAIN ?? process.env.CLERK_FRONTEND_API_URL;

export default {
  providers: [
    {
      domain: clerkIssuerDomain!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
