import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type DbCtx = QueryCtx | MutationCtx;

export async function getCurrentUser(ctx: DbCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  const user = await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (user) return user;

  return await getUserByClerkId(ctx, identity.subject);
}

export async function requireCurrentUser(ctx: DbCtx) {
  const user = await getCurrentUser(ctx);
  if (!user) throw new Error("Not authenticated");
  return user;
}

export async function ensureCurrentUser(ctx: MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");

  const existingByToken = await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const existing = existingByToken ?? await getUserByClerkId(ctx, identity.subject);

  const values: {
    clerkUserId?: string;
    email: string;
    name?: string;
    imageUrl?: string;
    lastSeenAt: number;
  } = {
    email: identity.email ?? "",
    lastSeenAt: Date.now(),
  };
  if (identity.subject) values.clerkUserId = identity.subject;
  if (identity.name) values.name = identity.name;
  if (identity.pictureUrl) values.imageUrl = identity.pictureUrl;

  if (existing) {
    await ctx.db.patch(existing._id, {
      tokenIdentifier: identity.tokenIdentifier,
      ...values,
    });
    const updated = await ctx.db.get(existing._id);
    if (!updated) throw new Error("User disappeared during update");
    return updated;
  }

  const userId = await ctx.db.insert("users", {
    tokenIdentifier: identity.tokenIdentifier,
    ...values,
  });
  const user = await ctx.db.get(userId);
  if (!user) throw new Error("User disappeared during insert");
  return user;
}

async function getUserByClerkId(ctx: DbCtx, clerkUserId: string | undefined) {
  if (!clerkUserId) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
    .unique();
}

export async function requireOrgMember(ctx: DbCtx, orgId: Id<"organizations">) {
  const user = await requireCurrentUser(ctx);
  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", user._id))
    .unique();

  if (!membership || membership.status !== "active") {
    throw new Error("Not authorized for this organization");
  }

  return { user, membership };
}
