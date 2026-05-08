import { v } from "convex/values";

export const integrationId = v.union(
  v.literal("postgres"),
  v.literal("mysql"),
  v.literal("convex"),
  v.literal("posthog"),
  v.literal("redis"),
  v.literal("mongodb"),
  v.literal("datafast"),
  v.literal("sentry"),
);

export const allIntegrationIds = [
  "postgres",
  "mysql",
  "convex",
  "posthog",
  "redis",
  "mongodb",
  "datafast",
  "sentry",
] as const;

export const userDoc = v.object({
  _id: v.id("users"),
  _creationTime: v.number(),
  tokenIdentifier: v.string(),
  email: v.string(),
  name: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  lastSeenAt: v.number(),
});

export const organizationDoc = v.object({
  _id: v.id("organizations"),
  _creationTime: v.number(),
  workosOrgId: v.optional(v.string()),
  name: v.string(),
  createdByUserId: v.id("users"),
  onboardingComplete: v.boolean(),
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
