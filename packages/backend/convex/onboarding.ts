import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireOrgMember } from "./lib/auth";
import { allIntegrationIds, integrationId, integrationSetupDoc } from "./lib/validators";

export const getIntegrationSetups = query({
  args: { orgId: v.id("organizations") },
  returns: v.array(integrationSetupDoc),
  handler: async (ctx, args) => {
    await requireOrgMember(ctx, args.orgId);

    return await ctx.db
      .query("integrationSetups")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .take(20);
  },
});

export const saveSelectedIntegrations = mutation({
  args: {
    orgId: v.id("organizations"),
    integrations: v.array(integrationId),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requireOrgMember(ctx, args.orgId);
    const selected = new Set(args.integrations);

    for (const integration of allIntegrationIds) {
      const existing = await ctx.db
        .query("integrationSetups")
        .withIndex("by_org_integration", (q) => q.eq("orgId", args.orgId).eq("integration", integration))
        .unique();

      const values = {
        selected: selected.has(integration),
        status: selected.has(integration) ? ("needs_local_config" as const) : ("disabled" as const),
        docsCompleted: false,
        updatedByUserId: user._id,
      };

      if (existing) {
        await ctx.db.patch(existing._id, values);
      } else {
        await ctx.db.insert("integrationSetups", {
          orgId: args.orgId,
          integration,
          ...values,
        });
      }
    }

    await ctx.db.patch(args.orgId, { onboardingComplete: selected.size > 0 });
    return null;
  },
});
