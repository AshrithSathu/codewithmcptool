import { v } from "convex/values";

export const integrationId = v.union(
  v.literal("postgres"),
  v.literal("mysql"),
  v.literal("convex"),
  v.literal("posthog"),
  v.literal("redis"),
  v.literal("mongodb"),
  v.literal("sentry"),
  v.literal("railway"),
  v.literal("supabase"),
  v.literal("datadog"),
  v.literal("gcp-logging"),
);

export const allIntegrationIds = [
  "postgres",
  "mysql",
  "convex",
  "posthog",
  "redis",
  "mongodb",
  "sentry",
  "railway",
  "supabase",
  "datadog",
  "gcp-logging",
] as const;

export const billingPlan = v.union(v.literal("free"), v.literal("premium"));

export const billingStatus = v.union(
  v.literal("none"),
  v.literal("checkout_started"),
  v.literal("active"),
  v.literal("on_hold"),
  v.literal("cancelled"),
  v.literal("expired"),
  v.literal("failed"),
);

export const userDoc = v.object({
  _id: v.id("users"),
  _creationTime: v.number(),
  tokenIdentifier: v.string(),
  workosUserId: v.optional(v.string()),
  email: v.string(),
  emailVerified: v.optional(v.boolean()),
  firstName: v.optional(v.union(v.string(), v.null())),
  lastName: v.optional(v.union(v.string(), v.null())),
  name: v.optional(v.string()),
  imageUrl: v.optional(v.union(v.string(), v.null())),
  profilePictureUrl: v.optional(v.union(v.string(), v.null())),
  externalId: v.optional(v.union(v.string(), v.null())),
  workosLastSignInAt: v.optional(v.union(v.string(), v.null())),
  workosOrganizationId: v.optional(v.union(v.string(), v.null())),
  workosRole: v.optional(v.union(v.string(), v.null())),
  workosRoles: v.optional(v.union(v.array(v.string()), v.null())),
  workosPermissions: v.optional(v.array(v.string())),
  workosFeatureFlags: v.optional(v.array(v.string())),
  workosImpersonator: v.optional(v.union(v.object({ email: v.string(), reason: v.union(v.string(), v.null()) }), v.null())),
  workosAuthenticationMethod: v.optional(v.union(v.string(), v.null())),
  workosMetadata: v.optional(v.any()),
  workosLocale: v.optional(v.union(v.string(), v.null())),
  workosCreatedAt: v.optional(v.string()),
  workosUpdatedAt: v.optional(v.string()),
  workosApiSyncedAt: v.optional(v.number()),
  workosApiRawUser: v.optional(v.any()),
  workosRawUser: v.optional(v.any()),
  workosRawAuthSession: v.optional(v.any()),
  welcomeEmailSentAt: v.optional(v.number()),
  welcomeEmailLastAttemptAt: v.optional(v.number()),
  welcomeEmailLastError: v.optional(v.string()),
  welcomeEmailResendId: v.optional(v.string()),
  lastSeenAt: v.number(),
});

export const organizationDoc = v.object({
  _id: v.id("organizations"),
  _creationTime: v.number(),
  workosOrgId: v.optional(v.string()),
  name: v.string(),
  createdByUserId: v.id("users"),
  onboardingComplete: v.boolean(),
  billingPlan: v.optional(billingPlan),
  billingStatus: v.optional(billingStatus),
  dodoCustomerId: v.optional(v.string()),
  dodoSubscriptionId: v.optional(v.string()),
  dodoCheckoutSessionId: v.optional(v.string()),
  dodoProductId: v.optional(v.string()),
  billingUpdatedAt: v.optional(v.number()),
  subscriptionActiveEmailSentAt: v.optional(v.number()),
  subscriptionActiveEmailLastAttemptAt: v.optional(v.number()),
  subscriptionActiveEmailLastError: v.optional(v.string()),
  subscriptionActiveEmailResendId: v.optional(v.string()),
});

export const membershipDoc = v.object({
  _id: v.id("memberships"),
  _creationTime: v.number(),
  orgId: v.id("organizations"),
  userId: v.id("users"),
  workosMembershipId: v.optional(v.string()),
  role: v.string(),
  status: v.union(v.literal("active"), v.literal("inactive"), v.literal("pending")),
});

export const integrationSetupDoc = v.object({
  _id: v.id("integrationSetups"),
  _creationTime: v.number(),
  orgId: v.id("organizations"),
  integration: integrationId,
  selected: v.boolean(),
  status: v.union(v.literal("needs_local_config"), v.literal("configured_locally"), v.literal("disabled")),
  docsCompleted: v.boolean(),
  updatedByUserId: v.id("users"),
});

export const mcpTokenPublicDoc = v.object({
  _id: v.id("mcpTokens"),
  _creationTime: v.number(),
  orgId: v.id("organizations"),
  name: v.string(),
  tokenPrefix: v.string(),
  enabledIntegrations: v.array(integrationId),
  scopes: v.array(v.string()),
  createdByUserId: v.id("users"),
  lastUsedAt: v.optional(v.number()),
  revokedAt: v.optional(v.number()),
});
