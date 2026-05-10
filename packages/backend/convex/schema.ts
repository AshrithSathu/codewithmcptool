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
  }).index("by_workos_org_id", ["workosOrgId"]),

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

  dodoCheckoutSessions: defineTable({
    orgId: v.id("organizations"),
    userId: v.id("users"),
    plan: v.union(v.literal("starter"), v.literal("pro")),
    dodoSessionId: v.string(),
    checkoutUrl: v.string(),
    productId: v.string(),
    createdAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_dodo_session_id", ["dodoSessionId"]),

  auditEvents: defineTable({
    orgId: v.optional(v.id("organizations")),
    userId: v.optional(v.id("users")),
    type: v.string(),
    metadata: v.optional(v.record(v.string(), v.union(v.string(), v.number(), v.boolean(), v.null()))),
    createdAt: v.number(),
  }).index("by_org", ["orgId"]),
});
