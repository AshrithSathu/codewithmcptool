import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { integrationId } from "./lib/validators";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    lastSeenAt: v.number(),
  })
    .index("by_token_identifier", ["tokenIdentifier"])
    .index("by_email", ["email"]),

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

  auditEvents: defineTable({
    orgId: v.optional(v.id("organizations")),
    userId: v.optional(v.id("users")),
    type: v.string(),
    metadata: v.optional(v.record(v.string(), v.union(v.string(), v.number(), v.boolean(), v.null()))),
    createdAt: v.number(),
  }).index("by_org", ["orgId"]),
});
