import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, query, type MutationCtx } from "./_generated/server";
import { requireOrgMember } from "./lib/auth";
import { billingPlan, billingStatus } from "./lib/validators";

const freeRequestLimit = 50;
const premiumPriceMonthlyCents = 1499;
const premiumCurrency = "USD" as const;

type BillingPlan = "free" | "premium";
type BillingStatus = "none" | "checkout_started" | "active" | "on_hold" | "cancelled" | "expired" | "failed";

export const getForOrg = query({
  args: { orgId: v.id("organizations") },
  returns: v.object({
    plan: billingPlan,
    status: billingStatus,
    requestCount: v.number(),
    freeRequestLimit: v.number(),
    remainingFreeRequests: v.number(),
    isPremium: v.boolean(),
    isFreeTrialComplete: v.boolean(),
    priceMonthlyCents: v.number(),
    currency: v.literal("USD"),
    dodoCustomerId: v.optional(v.string()),
    dodoSubscriptionId: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    await requireOrgMember(ctx, args.orgId);

    const org = await ctx.db.get(args.orgId);
    if (!org) throw new Error("Organization not found");

    const usage = await ctx.db
      .query("organizationUsage")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .unique();
    const requestCount = usage?.requestCount ?? 0;
    const plan = org.billingPlan ?? "free";
    const status = org.billingStatus ?? "none";
    const isPremium = isPremiumAccess(plan, status);

    return {
      plan,
      status,
      requestCount,
      freeRequestLimit,
      remainingFreeRequests: Math.max(freeRequestLimit - requestCount, 0),
      isPremium,
      isFreeTrialComplete: !isPremium && requestCount >= freeRequestLimit,
      priceMonthlyCents: premiumPriceMonthlyCents,
      currency: premiumCurrency,
      ...(org.dodoCustomerId ? { dodoCustomerId: org.dodoCustomerId } : {}),
      ...(org.dodoSubscriptionId ? { dodoSubscriptionId: org.dodoSubscriptionId } : {}),
    };
  },
});

export const createCheckoutSession = action({
  args: { orgId: v.id("organizations") },
  returns: v.object({ checkoutUrl: v.string(), sessionId: v.string() }),
  handler: async (ctx, args) => {
    const checkoutContext: {
      orgId: Id<"organizations">;
      userId: Id<"users">;
      userEmail: string;
      userName?: string;
      orgName: string;
    } = await ctx.runQuery(internal.billing.getCheckoutContext, { orgId: args.orgId });

    const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
    const productId = process.env.DODO_PREMIUM_PRODUCT_ID?.trim();
    if (!apiKey) throw new Error("Missing DODO_PAYMENTS_API_KEY");
    if (!productId) throw new Error("Missing DODO_PREMIUM_PRODUCT_ID");

    const environment = process.env.DODO_PAYMENTS_ENVIRONMENT?.trim() || "test_mode";
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
    const returnUrl = process.env.DODO_CHECKOUT_RETURN_URL?.trim() || (appUrl ? `${appUrl}/app?checkout=success` : undefined);
    const cancelUrl = process.env.DODO_CHECKOUT_CANCEL_URL?.trim() || (appUrl ? `${appUrl}/app?checkout=cancelled` : undefined);

    const response = await fetch(`${getDodoBaseUrl(environment)}/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: {
          email: checkoutContext.userEmail,
          name: checkoutContext.userName,
        },
        billing_currency: premiumCurrency,
        return_url: returnUrl,
        cancel_url: cancelUrl,
        metadata: {
          org_id: checkoutContext.orgId,
          user_id: checkoutContext.userId,
          org_name: checkoutContext.orgName,
          plan: "premium_unlimited",
        },
      }),
    });

    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(`Dodo checkout failed (${response.status}): ${responseText}`);
    }

    const session = JSON.parse(responseText) as { checkout_url?: string | null; session_id?: string };
    if (!session.checkout_url || !session.session_id) {
      throw new Error("Dodo checkout did not return a checkout URL");
    }

    await ctx.runMutation(internal.billing.recordCheckoutSession, {
      orgId: args.orgId,
      productId,
      sessionId: session.session_id,
    });

    return { checkoutUrl: session.checkout_url, sessionId: session.session_id };
  },
});

export const getCheckoutContext = internalQuery({
  args: { orgId: v.id("organizations") },
  returns: v.object({
    orgId: v.id("organizations"),
    userId: v.id("users"),
    userEmail: v.string(),
    userName: v.optional(v.string()),
    orgName: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user } = await requireOrgMember(ctx, args.orgId);
    const org = await ctx.db.get(args.orgId);
    if (!org) throw new Error("Organization not found");

    return {
      orgId: org._id,
      userId: user._id,
      userEmail: user.email,
      ...(user.name ? { userName: user.name } : {}),
      orgName: org.name,
    };
  },
});

export const recordCheckoutSession = internalMutation({
  args: {
    orgId: v.id("organizations"),
    productId: v.string(),
    sessionId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orgId, {
      billingPlan: "free",
      billingStatus: "checkout_started",
      dodoCheckoutSessionId: args.sessionId,
      dodoProductId: args.productId,
      billingUpdatedAt: Date.now(),
    });
    return null;
  },
});

export const applyDodoWebhook = internalMutation({
  args: {
    webhookId: v.string(),
    payload: v.any(),
  },
  returns: v.object({
    orgId: v.optional(v.id("organizations")),
    status: v.optional(billingStatus),
    shouldSendSubscriptionActiveEmail: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("dodoWebhookEvents")
      .withIndex("by_webhook_id", (q) => q.eq("webhookId", args.webhookId))
      .unique();
    if (existing) return { shouldSendSubscriptionActiveEmail: false };

    const now = Date.now();
    const eventType = readString(args.payload, ["type"]) ?? "unknown";
    if (!eventType.startsWith("subscription.")) {
      await ctx.db.insert("dodoWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        processingStatus: "ignored",
        processedAt: now,
      });
      return { shouldSendSubscriptionActiveEmail: false };
    }

    const orgId = await resolveWebhookOrgId(ctx, args.payload);
    if (!orgId) {
      await ctx.db.insert("dodoWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        processingStatus: "failed",
        error: "Unable to resolve organization for Dodo webhook",
        processedAt: now,
      });
      return { shouldSendSubscriptionActiveEmail: false };
    }

    const status = mapSubscriptionStatus(eventType, readString(args.payload, ["data", "status"]));
    await ctx.db.patch(orgId, {
      billingPlan: isPremiumAccess("premium", status) ? "premium" : "free",
      billingStatus: status,
      ...stringPatch("dodoCustomerId", readString(
        args.payload,
        ["data", "customer", "customer_id"],
        ["data", "customer", "id"],
        ["data", "customer_id"],
      )),
      ...stringPatch("dodoSubscriptionId", readString(
        args.payload,
        ["data", "subscription_id"],
        ["data", "id"],
      )),
      ...stringPatch("dodoProductId", readString(
        args.payload,
        ["data", "product_id"],
        ["data", "product", "product_id"],
        ["data", "product", "id"],
      )),
      billingUpdatedAt: now,
    });

    await ctx.db.insert("dodoWebhookEvents", {
      webhookId: args.webhookId,
      eventType,
      orgId,
      processingStatus: "processed",
      processedAt: now,
    });
    return {
      orgId,
      status,
      shouldSendSubscriptionActiveEmail: status === "active",
    };
  },
});

function getDodoBaseUrl(environment: string) {
  return environment === "live_mode" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
}

function isPremiumAccess(plan: BillingPlan, status: BillingStatus) {
  return plan === "premium" && status === "active";
}

function mapSubscriptionStatus(eventType: string, rawStatus: string | null): BillingStatus {
  const normalized = rawStatus?.toLowerCase();
  if (normalized === "active") return "active";
  if (normalized === "on_hold") return "on_hold";
  if (normalized === "cancelled" || normalized === "canceled") return "cancelled";
  if (normalized === "expired") return "expired";
  if (normalized === "failed") return "failed";

  if (eventType === "subscription.active" || eventType === "subscription.renewed" || eventType === "subscription.plan_changed" || eventType === "subscription.updated") {
    return "active";
  }
  if (eventType === "subscription.on_hold") return "on_hold";
  if (eventType === "subscription.cancelled") return "cancelled";
  if (eventType === "subscription.expired") return "expired";
  if (eventType === "subscription.failed") return "failed";
  return "none";
}

async function resolveWebhookOrgId(ctx: MutationCtx, payload: unknown) {
  const metadataOrgId = readString(
    payload,
    ["data", "metadata", "org_id"],
    ["data", "metadata", "orgId"],
    ["metadata", "org_id"],
    ["metadata", "orgId"],
  );
  const orgByMetadata = await getExistingOrg(ctx, metadataOrgId);
  if (orgByMetadata) return orgByMetadata;

  const subscriptionId = readString(payload, ["data", "subscription_id"], ["data", "id"]);
  if (subscriptionId) {
    const org = await ctx.db
      .query("organizations")
      .withIndex("by_dodo_subscription_id", (q) => q.eq("dodoSubscriptionId", subscriptionId))
      .unique();
    if (org) return org._id;
  }

  const customerId = readString(payload, ["data", "customer", "customer_id"], ["data", "customer", "id"], ["data", "customer_id"]);
  if (customerId) {
    const org = await ctx.db
      .query("organizations")
      .withIndex("by_dodo_customer_id", (q) => q.eq("dodoCustomerId", customerId))
      .unique();
    if (org) return org._id;
  }

  const customerEmail = readString(payload, ["data", "customer", "email"], ["data", "customer_email"]);
  if (!customerEmail) return null;

  const user = await ctx.db
    .query("users")
    .withIndex("by_email", (q) => q.eq("email", customerEmail))
    .unique();
  if (!user) return null;

  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("userId", user._id))
    .first();
  return membership?.orgId ?? null;
}

async function getExistingOrg(ctx: MutationCtx, orgIdText: string | null) {
  if (!orgIdText) return null;
  try {
    const org = await ctx.db.get(orgIdText as Id<"organizations">);
    return org?._id ?? null;
  } catch {
    return null;
  }
}

function readString(value: unknown, ...paths: string[][]) {
  for (const path of paths) {
    const found = readPath(value, path);
    if (typeof found === "string" && found.trim()) return found.trim();
  }
  return null;
}

function readPath(value: unknown, path: string[]) {
  let current = value;
  for (const key of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return null;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function stringPatch(field: "dodoCustomerId" | "dodoSubscriptionId" | "dodoProductId", value: string | null) {
  return value ? { [field]: value } : {};
}
