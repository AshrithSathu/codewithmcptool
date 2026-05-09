import { v } from "convex/values";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { requireOrgMember } from "./lib/auth";

const dodoPlan = v.union(v.literal("starter"), v.literal("pro"));

const dodoCheckoutSessionDoc = v.object({
  _id: v.id("dodoCheckoutSessions"),
  _creationTime: v.number(),
  orgId: v.id("organizations"),
  userId: v.id("users"),
  plan: dodoPlan,
  dodoSessionId: v.string(),
  checkoutUrl: v.string(),
  productId: v.string(),
  createdAt: v.number(),
});

export const listCheckoutSessions = query({
  args: { orgId: v.id("organizations") },
  returns: v.array(dodoCheckoutSessionDoc),
  handler: async (ctx, args) => {
    await requireOrgMember(ctx, args.orgId);

    return await ctx.db
      .query("dodoCheckoutSessions")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .order("desc")
      .take(10);
  },
});

export const createCheckoutSession = action({
  args: {
    orgId: v.id("organizations"),
    plan: dodoPlan,
    returnUrl: v.string(),
    cancelUrl: v.string(),
  },
  returns: v.object({
    checkoutUrl: v.string(),
    sessionId: v.string(),
  }),
  handler: async (ctx, args): Promise<{ checkoutUrl: string; sessionId: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const context = await ctx.runQuery(internal.payments.getCheckoutContext, {
      orgId: args.orgId,
      tokenIdentifier: identity.tokenIdentifier,
    });
    if (!context) throw new Error("Not authorized for this organization");

    const productId = getDodoProductId(args.plan);
    const checkout = await createDodoCheckoutSession({
      cancelUrl: args.cancelUrl,
      email: context.email,
      name: context.name,
      orgId: args.orgId,
      plan: args.plan,
      productId,
      returnUrl: args.returnUrl,
      userId: context.userId,
    });

    await ctx.runMutation(internal.payments.recordCheckoutSession, {
      checkoutUrl: checkout.checkoutUrl,
      dodoSessionId: checkout.sessionId,
      orgId: args.orgId,
      plan: args.plan,
      productId,
      userId: context.userId,
    });

    return checkout;
  },
});

export const getCheckoutContext = internalQuery({
  args: {
    orgId: v.id("organizations"),
    tokenIdentifier: v.string(),
  },
  returns: v.union(
    v.object({
      email: v.string(),
      name: v.optional(v.string()),
      userId: v.id("users"),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();
    if (!user) return null;

    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", user._id))
      .unique();
    if (!membership || membership.status !== "active") return null;

    return {
      email: user.email,
      name: user.name,
      userId: user._id,
    };
  },
});

export const recordCheckoutSession = internalMutation({
  args: {
    orgId: v.id("organizations"),
    userId: v.id("users"),
    plan: dodoPlan,
    dodoSessionId: v.string(),
    checkoutUrl: v.string(),
    productId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("dodoCheckoutSessions", {
      orgId: args.orgId,
      userId: args.userId,
      plan: args.plan,
      dodoSessionId: args.dodoSessionId,
      checkoutUrl: args.checkoutUrl,
      productId: args.productId,
      createdAt: Date.now(),
    });

    return null;
  },
});

type DodoPlan = "starter" | "pro";

type DodoCheckoutInput = {
  cancelUrl: string;
  email: string;
  name?: string;
  orgId: string;
  plan: DodoPlan;
  productId: string;
  returnUrl: string;
  userId: string;
};

type DodoCheckoutResponse = {
  checkout_url?: string | null;
  session_id?: string;
};

function getDodoProductId(plan: DodoPlan) {
  const envName = plan === "starter" ? "DODO_PAYMENTS_STARTER_PRODUCT_ID" : "DODO_PAYMENTS_PRO_PRODUCT_ID";
  const productId = process.env[envName]?.trim();
  if (!productId) throw new Error(`${envName} is not configured`);
  return productId;
}

async function createDodoCheckoutSession(input: DodoCheckoutInput) {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) throw new Error("DODO_PAYMENTS_API_KEY is not configured");

  const response = await fetch(`${getDodoApiBaseUrl()}/checkouts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      cancel_url: input.cancelUrl,
      customer: {
        email: input.email,
        name: input.name ?? null,
      },
      feature_flags: {
        allow_discount_code: true,
        allow_phone_number_collection: false,
      },
      metadata: {
        org_id: input.orgId,
        plan: input.plan,
        source: "comie_web",
        user_id: input.userId,
      },
      product_cart: [{ product_id: input.productId, quantity: 1 }],
      return_url: input.returnUrl,
    }),
  });

  if (!response.ok) {
    throw new Error(`Dodo checkout session failed with status ${response.status}`);
  }

  const body = (await response.json()) as DodoCheckoutResponse;
  if (!body.checkout_url || !body.session_id) {
    throw new Error("Dodo checkout session response was missing checkout_url or session_id");
  }

  return { checkoutUrl: body.checkout_url, sessionId: body.session_id };
}

function getDodoApiBaseUrl() {
  return process.env.DODO_PAYMENTS_ENVIRONMENT?.trim() === "live_mode"
    ? "https://live.dodopayments.com"
    : "https://test.dodopayments.com";
}
