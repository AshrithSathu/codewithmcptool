import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { ensureCurrentUser, getCurrentUser } from "./lib/auth";
import { userDoc } from "./lib/validators";

export const current = query({
  args: {},
  returns: v.union(userDoc, v.null()),
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

export const upsertCurrent = mutation({
  args: {
    workosUserId: v.string(),
    email: v.string(),
    emailVerified: v.boolean(),
    firstName: v.union(v.string(), v.null()),
    lastName: v.union(v.string(), v.null()),
    profilePictureUrl: v.union(v.string(), v.null()),
    externalId: v.union(v.string(), v.null()),
    workosLastSignInAt: v.union(v.string(), v.null()),
    workosOrganizationId: v.union(v.string(), v.null()),
    workosRole: v.union(v.string(), v.null()),
    workosRoles: v.union(v.array(v.string()), v.null()),
    workosPermissions: v.array(v.string()),
    workosFeatureFlags: v.array(v.string()),
    workosImpersonator: v.union(v.object({ email: v.string(), reason: v.union(v.string(), v.null()) }), v.null()),
    workosAuthenticationMethod: v.union(v.string(), v.null()),
    workosCreatedAt: v.string(),
    workosUpdatedAt: v.string(),
    workosRawUser: v.any(),
    workosRawAuthSession: v.any(),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const user = await ensureCurrentUser(ctx);
    const fullName = [args.firstName, args.lastName].filter(Boolean).join(" ").trim();
    const profileValues: {
      workosUserId: string;
      email: string;
      emailVerified: boolean;
      firstName: string | null;
      lastName: string | null;
      name?: string;
      imageUrl: string | null;
      profilePictureUrl: string | null;
      externalId: string | null;
      workosLastSignInAt: string | null;
      workosOrganizationId: string | null;
      workosRole: string | null;
      workosRoles: string[] | null;
      workosPermissions: string[];
      workosFeatureFlags: string[];
      workosImpersonator: { email: string; reason: string | null } | null;
      workosAuthenticationMethod: string | null;
      workosCreatedAt: string;
      workosUpdatedAt: string;
      workosRawUser: unknown;
      workosRawAuthSession: unknown;
      lastSeenAt: number;
    } = {
      workosUserId: args.workosUserId,
      email: args.email,
      emailVerified: args.emailVerified,
      firstName: args.firstName,
      lastName: args.lastName,
      imageUrl: args.profilePictureUrl,
      profilePictureUrl: args.profilePictureUrl,
      externalId: args.externalId,
      workosLastSignInAt: args.workosLastSignInAt,
      workosOrganizationId: args.workosOrganizationId,
      workosRole: args.workosRole,
      workosRoles: args.workosRoles,
      workosPermissions: args.workosPermissions,
      workosFeatureFlags: args.workosFeatureFlags,
      workosImpersonator: args.workosImpersonator,
      workosAuthenticationMethod: args.workosAuthenticationMethod,
      workosCreatedAt: args.workosCreatedAt,
      workosUpdatedAt: args.workosUpdatedAt,
      workosRawUser: args.workosRawUser,
      workosRawAuthSession: args.workosRawAuthSession,
      lastSeenAt: Date.now(),
    };
    if (fullName) profileValues.name = fullName;

    await ctx.db.patch(user._id, profileValues);

    const existingMembership = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(1);

    if (existingMembership.length === 0) {
      const orgId = await ctx.db.insert("organizations", {
        name: defaultWorkspaceName(fullName || undefined, args.email),
        createdByUserId: user._id,
        onboardingComplete: false,
      });

      await ctx.db.insert("memberships", {
        orgId,
        userId: user._id,
        role: "admin",
        status: "active",
      });
    }

    return user._id;
  },
});

export const refreshCurrentFromWorkos = action({
  args: {},
  returns: v.object({
    synced: v.boolean(),
    reason: v.optional(v.string()),
  }),
  handler: async (ctx): Promise<{ synced: boolean; reason?: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const current = await ctx.runQuery(internal.users.getCurrentForWorkosSync, {
      tokenIdentifier: identity.tokenIdentifier,
    });
    if (!current?.workosUserId) return { synced: false, reason: "missing_workos_user_id" };

    const apiKey = process.env.WORKOS_API_KEY;
    if (!apiKey) return { synced: false, reason: "missing_workos_api_key" };

    const response = await fetch(
      `https://api.workos.com/user_management/users/${encodeURIComponent(current.workosUserId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );
    if (!response.ok) return { synced: false, reason: `workos_api_${response.status}` };

    const rawUser = await response.json() as WorkosApiUser;
    await ctx.runMutation(internal.users.applyWorkosApiUser, {
      tokenIdentifier: identity.tokenIdentifier,
      workosUserId: rawUser.id,
      email: rawUser.email,
      emailVerified: rawUser.email_verified,
      firstName: rawUser.first_name ?? null,
      lastName: rawUser.last_name ?? null,
      profilePictureUrl: rawUser.profile_picture_url ?? null,
      externalId: rawUser.external_id ?? null,
      workosLastSignInAt: rawUser.last_sign_in_at ?? null,
      workosMetadata: rawUser.metadata ?? null,
      workosLocale: rawUser.locale ?? null,
      workosCreatedAt: rawUser.created_at,
      workosUpdatedAt: rawUser.updated_at,
      workosApiRawUser: rawUser,
    });

    return { synced: true };
  },
});

export const getCurrentForWorkosSync = internalQuery({
  args: { tokenIdentifier: v.string() },
  returns: v.union(v.object({ workosUserId: v.optional(v.string()) }), v.null()),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();

    if (!user) return null;
    return { workosUserId: user.workosUserId };
  },
});

export const applyWorkosApiUser = internalMutation({
  args: {
    tokenIdentifier: v.string(),
    workosUserId: v.string(),
    email: v.string(),
    emailVerified: v.boolean(),
    firstName: v.union(v.string(), v.null()),
    lastName: v.union(v.string(), v.null()),
    profilePictureUrl: v.union(v.string(), v.null()),
    externalId: v.union(v.string(), v.null()),
    workosLastSignInAt: v.union(v.string(), v.null()),
    workosMetadata: v.any(),
    workosLocale: v.union(v.string(), v.null()),
    workosCreatedAt: v.string(),
    workosUpdatedAt: v.string(),
    workosApiRawUser: v.any(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();
    if (!user) return null;

    const fullName = [args.firstName, args.lastName].filter(Boolean).join(" ").trim();
    const patch: {
      workosUserId: string;
      email: string;
      emailVerified: boolean;
      firstName: string | null;
      lastName: string | null;
      name?: string;
      imageUrl: string | null;
      profilePictureUrl: string | null;
      externalId: string | null;
      workosLastSignInAt: string | null;
      workosMetadata: unknown;
      workosLocale: string | null;
      workosCreatedAt: string;
      workosUpdatedAt: string;
      workosApiSyncedAt: number;
      workosApiRawUser: unknown;
    } = {
      workosUserId: args.workosUserId,
      email: args.email,
      emailVerified: args.emailVerified,
      firstName: args.firstName,
      lastName: args.lastName,
      imageUrl: args.profilePictureUrl,
      profilePictureUrl: args.profilePictureUrl,
      externalId: args.externalId,
      workosLastSignInAt: args.workosLastSignInAt,
      workosMetadata: args.workosMetadata,
      workosLocale: args.workosLocale,
      workosCreatedAt: args.workosCreatedAt,
      workosUpdatedAt: args.workosUpdatedAt,
      workosApiSyncedAt: Date.now(),
      workosApiRawUser: args.workosApiRawUser,
    };
    if (fullName) patch.name = fullName;

    await ctx.db.patch(user._id, patch);
    return null;
  },
});

function defaultWorkspaceName(name: string | undefined, email: string) {
  const owner = name?.trim() || email.split("@")[0]?.trim() || "My";
  return `${owner} workspace`;
}

type WorkosApiUser = {
  object: "user";
  id: string;
  email: string;
  email_verified: boolean;
  first_name?: string | null;
  last_name?: string | null;
  profile_picture_url?: string | null;
  external_id?: string | null;
  metadata?: unknown;
  last_sign_in_at?: string | null;
  locale?: string | null;
  created_at: string;
  updated_at: string;
};
