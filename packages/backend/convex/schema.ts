import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { integrationId } from "./lib/validators";

export default defineSchema({
  users: defineTable({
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
  })
    .index("by_token_identifier", ["tokenIdentifier"])
    .index("by_email", ["email"])
    .index("by_workos_user_id", ["workosUserId"]),

  organizations: defineTable({
    workosOrgId: v.optional(v.string()),
    name: v.string(),
    createdByUserId: v.id("users"),
    onboardingComplete: v.boolean(),
    billingPlan: v.optional(v.union(v.literal("free"), v.literal("premium"))),
    billingStatus: v.optional(v.union(
      v.literal("none"),
      v.literal("checkout_started"),
      v.literal("active"),
      v.literal("on_hold"),
      v.literal("cancelled"),
      v.literal("expired"),
      v.literal("failed"),
    )),
    dodoCustomerId: v.optional(v.string()),
    dodoSubscriptionId: v.optional(v.string()),
    dodoCheckoutSessionId: v.optional(v.string()),
    dodoProductId: v.optional(v.string()),
    billingUpdatedAt: v.optional(v.number()),
    subscriptionActiveEmailSentAt: v.optional(v.number()),
    subscriptionActiveEmailLastAttemptAt: v.optional(v.number()),
    subscriptionActiveEmailLastError: v.optional(v.string()),
    subscriptionActiveEmailResendId: v.optional(v.string()),
  })
    .index("by_workos_org_id", ["workosOrgId"])
    .index("by_dodo_customer_id", ["dodoCustomerId"])
    .index("by_dodo_subscription_id", ["dodoSubscriptionId"]),

  memberships: defineTable({
    orgId: v.id("organizations"),
    userId: v.id("users"),
    workosMembershipId: v.optional(v.string()),
    role: v.string(),
    status: v.union(v.literal("active"), v.literal("inactive"), v.literal("pending")),
  })
    .index("by_org", ["orgId"])
    .index("by_user", ["userId"])
    .index("by_org_user", ["orgId", "userId"]),

  integrationSetups: defineTable({
    orgId: v.id("organizations"),
    integration: integrationId,
    selected: v.boolean(),
    status: v.union(v.literal("needs_local_config"), v.literal("configured_locally"), v.literal("disabled")),
    docsCompleted: v.boolean(),
    updatedByUserId: v.id("users"),
  })
    .index("by_org", ["orgId"])
    .index("by_org_integration", ["orgId", "integration"]),

  mcpTokens: defineTable({
    orgId: v.id("organizations"),
    name: v.string(),
    tokenPrefix: v.string(),
    secretHash: v.string(),
    enabledIntegrations: v.array(integrationId),
    scopes: v.array(v.string()),
    createdByUserId: v.id("users"),
    lastUsedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_token_prefix", ["tokenPrefix"]),

  organizationUsage: defineTable({
    orgId: v.id("organizations"),
    requestCount: v.number(),
    freeLimit: v.number(),
    firstRequestAt: v.number(),
    lastRequestAt: v.number(),
    trialEndedAt: v.optional(v.number()),
    trialEndNotifiedAt: v.optional(v.number()),
  }).index("by_org", ["orgId"]),

  mcpTokenUsage: defineTable({
    orgId: v.id("organizations"),
    tokenId: v.id("mcpTokens"),
    requestCount: v.number(),
    freeLimit: v.number(),
    firstRequestAt: v.number(),
    lastRequestAt: v.number(),
    trialEndedAt: v.optional(v.number()),
    trialEndNotifiedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_token", ["tokenId"]),

  dodoWebhookEvents: defineTable({
    webhookId: v.string(),
    eventType: v.string(),
    orgId: v.optional(v.id("organizations")),
    processingStatus: v.union(v.literal("processed"), v.literal("ignored"), v.literal("failed")),
    error: v.optional(v.string()),
    processedAt: v.number(),
  }).index("by_webhook_id", ["webhookId"]),

  auditEvents: defineTable({
    orgId: v.optional(v.id("organizations")),
    userId: v.optional(v.id("users")),
    type: v.string(),
    metadata: v.optional(v.record(v.string(), v.union(v.string(), v.number(), v.boolean(), v.null()))),
    createdAt: v.number(),
  }).index("by_org", ["orgId"]),
});
