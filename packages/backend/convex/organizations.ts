import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { ensureCurrentUser, getCurrentUser } from "./lib/auth";
import { membershipDoc, organizationDoc } from "./lib/validators";

export const listForCurrentUser = query({
  args: {},
  returns: v.array(
    v.object({
      membership: membershipDoc,
      organization: v.union(organizationDoc, v.null()),
    }),
  ),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];

    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(50);

    return await Promise.all(
      memberships.map(async (membership) => ({
        membership,
        organization: await ctx.db.get(membership.orgId),
      })),
    );
  },
});

export const createLocalOrg = mutation({
  args: { name: v.string() },
  returns: v.id("organizations"),
  handler: async (ctx, args) => {
    const user = await ensureCurrentUser(ctx);
    const existingMembership = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();
    if (existingMembership) return existingMembership.orgId;

    const name = args.name.trim();
    if (!name) throw new Error("Organization name is required");

    const orgId = await ctx.db.insert("organizations", {
      name,
      createdByUserId: user._id,
      onboardingComplete: false,
    });

    await ctx.db.insert("memberships", {
      orgId,
      userId: user._id,
      role: "admin",
      status: "active",
    });

    return orgId;
  },
});
