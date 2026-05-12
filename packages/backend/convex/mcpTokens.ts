/// <reference types="node" />

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { requireOrgMember } from "./lib/auth";
import { billingPlan, integrationId, mcpTokenPublicDoc } from "./lib/validators";

const tokenPrefixLength = 18;
const freeRequestLimit = 50;

export const listForOrg = query({
  args: { orgId: v.id("organizations") },
  returns: v.array(mcpTokenPublicDoc),
  handler: async (ctx, args) => {
    await requireOrgMember(ctx, args.orgId);

    const tokens = await ctx.db
      .query("mcpTokens")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .take(100);

    return tokens.map(({ secretHash: _secretHash, ...token }) => token);
  },
});

export const issueMcpToken = action({
  args: {
    orgId: v.id("organizations"),
    name: v.string(),
    enabledIntegrations: v.array(integrationId),
  },
  returns: v.object({
    token: v.string(),
    tokenPrefix: v.string(),
    tokenId: v.id("mcpTokens"),
  }),
  handler: async (ctx, args): Promise<{ token: string; tokenPrefix: string; tokenId: Id<"mcpTokens"> }> => {
    const token = generateMcpToken();
    const tokenPrefix = token.slice(0, tokenPrefixLength);
    const secretHash = await sha256Hex(token);

    const tokenId: Id<"mcpTokens"> = await ctx.runMutation(internal.mcpTokens.insertIssuedToken, {
      orgId: args.orgId,
      name: args.name,
      tokenPrefix,
      secretHash,
      enabledIntegrations: args.enabledIntegrations,
    });

    return { token, tokenPrefix, tokenId };
  },
});

export const verifyMcpToken = action({
  args: {
    token: v.string(),
    serviceSecret: v.string(),
  },
  returns: v.union(
    v.object({
      orgId: v.id("organizations"),
      tokenId: v.id("mcpTokens"),
      enabledIntegrations: v.array(integrationId),
      billing: v.object({
        accessAllowed: v.boolean(),
        plan: billingPlan,
        requestCount: v.number(),
        freeRequestLimit: v.number(),
        remainingFreeRequests: v.number(),
        message: v.optional(v.string()),
      }),
    }),
    v.null(),
  ),
  handler: async (
    ctx,
    args,
  ): Promise<TokenVerificationResult | null> => {
    const expectedServiceSecret = process.env.MCP_CONVEX_SERVICE_SECRET;
    if (!expectedServiceSecret || args.serviceSecret !== expectedServiceSecret) return null;

    const tokenPrefix = args.token.slice(0, tokenPrefixLength);
    const secretHash = await sha256Hex(args.token);
    return await ctx.runMutation(internal.mcpTokens.consumeTokenRequest, { tokenPrefix, secretHash });
  },
});

type TokenVerificationResult = {
  orgId: Id<"organizations">;
  tokenId: Id<"mcpTokens">;
  enabledIntegrations: Doc<"mcpTokens">["enabledIntegrations"];
  billing: {
    accessAllowed: boolean;
    plan: "free" | "premium";
    requestCount: number;
    freeRequestLimit: number;
    remainingFreeRequests: number;
    message?: string;
  };
};

export const insertIssuedToken = internalMutation({
  args: {
    orgId: v.id("organizations"),
    name: v.string(),
    tokenPrefix: v.string(),
    secretHash: v.string(),
    enabledIntegrations: v.array(integrationId),
  },
  returns: v.id("mcpTokens"),
  handler: async (ctx, args) => {
    const { user } = await requireOrgMember(ctx, args.orgId);
    const name = args.name.trim() || "MCP token";

    return await ctx.db.insert("mcpTokens", {
      orgId: args.orgId,
      name,
      tokenPrefix: args.tokenPrefix,
      secretHash: args.secretHash,
      enabledIntegrations: args.enabledIntegrations,
      scopes: ["mcp:read"],
      createdByUserId: user._id,
    });
  },
});

export const findValidTokenByHash = internalQuery({
  args: {
    tokenPrefix: v.string(),
    secretHash: v.string(),
  },
  returns: v.union(
    v.object({
      _id: v.id("mcpTokens"),
      _creationTime: v.number(),
      orgId: v.id("organizations"),
      name: v.string(),
      tokenPrefix: v.string(),
      secretHash: v.string(),
      enabledIntegrations: v.array(integrationId),
      scopes: v.array(v.string()),
      createdByUserId: v.id("users"),
      lastUsedAt: v.optional(v.number()),
      revokedAt: v.optional(v.number()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const token = await ctx.db
      .query("mcpTokens")
      .withIndex("by_token_prefix", (q) => q.eq("tokenPrefix", args.tokenPrefix))
      .unique();

    if (!token || token.revokedAt || token.secretHash !== args.secretHash) return null;
    return token;
  },
});

export const consumeTokenRequest = internalMutation({
  args: {
    tokenPrefix: v.string(),
    secretHash: v.string(),
  },
  returns: v.union(
    v.object({
      orgId: v.id("organizations"),
      tokenId: v.id("mcpTokens"),
      enabledIntegrations: v.array(integrationId),
      billing: v.object({
        accessAllowed: v.boolean(),
        plan: billingPlan,
        requestCount: v.number(),
        freeRequestLimit: v.number(),
        remainingFreeRequests: v.number(),
        message: v.optional(v.string()),
      }),
    }),
    v.null(),
  ),
  handler: async (ctx, args): Promise<TokenVerificationResult | null> => {
    const token = await ctx.db
      .query("mcpTokens")
      .withIndex("by_token_prefix", (q) => q.eq("tokenPrefix", args.tokenPrefix))
      .unique();

    if (!token || token.revokedAt || token.secretHash !== args.secretHash) return null;

    const now = Date.now();
    const org = await ctx.db.get(token.orgId);
    const plan = org?.billingPlan === "premium" && org.billingStatus === "active" ? "premium" : "free";

    const orgUsage = await ctx.db
      .query("organizationUsage")
      .withIndex("by_org", (q) => q.eq("orgId", token.orgId))
      .unique();
    const tokenUsage = await ctx.db
      .query("mcpTokenUsage")
      .withIndex("by_token", (q) => q.eq("tokenId", token._id))
      .unique();

    const orgRequestCount = (orgUsage?.requestCount ?? 0) + 1;
    const tokenRequestCount = (tokenUsage?.requestCount ?? 0) + 1;
    const accessAllowed = plan === "premium" || orgRequestCount <= freeRequestLimit;
    const orgTrialEndedAt = plan === "free" && orgRequestCount >= freeRequestLimit ? (orgUsage?.trialEndedAt ?? now) : undefined;
    const orgTrialEndNotifiedAt = plan === "free" && orgRequestCount > freeRequestLimit ? (orgUsage?.trialEndNotifiedAt ?? now) : undefined;
    const tokenTrialEndedAt = plan === "free" && tokenRequestCount >= freeRequestLimit ? (tokenUsage?.trialEndedAt ?? now) : undefined;
    const tokenTrialEndNotifiedAt = plan === "free" && tokenRequestCount > freeRequestLimit ? (tokenUsage?.trialEndNotifiedAt ?? now) : undefined;

    if (orgUsage) {
      await ctx.db.patch(orgUsage._id, {
        requestCount: orgRequestCount,
        freeLimit: freeRequestLimit,
        lastRequestAt: now,
        ...(orgTrialEndedAt ? { trialEndedAt: orgTrialEndedAt } : {}),
        ...(orgTrialEndNotifiedAt ? { trialEndNotifiedAt: orgTrialEndNotifiedAt } : {}),
      });
    } else {
      await ctx.db.insert("organizationUsage", {
        orgId: token.orgId,
        requestCount: orgRequestCount,
        freeLimit: freeRequestLimit,
        firstRequestAt: now,
        lastRequestAt: now,
        ...(orgTrialEndedAt ? { trialEndedAt: orgTrialEndedAt } : {}),
        ...(orgTrialEndNotifiedAt ? { trialEndNotifiedAt: orgTrialEndNotifiedAt } : {}),
      });
    }

    if (tokenUsage) {
      await ctx.db.patch(tokenUsage._id, {
        requestCount: tokenRequestCount,
        freeLimit: freeRequestLimit,
        lastRequestAt: now,
        ...(tokenTrialEndedAt ? { trialEndedAt: tokenTrialEndedAt } : {}),
        ...(tokenTrialEndNotifiedAt ? { trialEndNotifiedAt: tokenTrialEndNotifiedAt } : {}),
      });
    } else {
      await ctx.db.insert("mcpTokenUsage", {
        orgId: token.orgId,
        tokenId: token._id,
        requestCount: tokenRequestCount,
        freeLimit: freeRequestLimit,
        firstRequestAt: now,
        lastRequestAt: now,
        ...(tokenTrialEndedAt ? { trialEndedAt: tokenTrialEndedAt } : {}),
        ...(tokenTrialEndNotifiedAt ? { trialEndNotifiedAt: tokenTrialEndNotifiedAt } : {}),
      });
    }

    await ctx.db.patch(token._id, { lastUsedAt: now });

    return {
      orgId: token.orgId,
      tokenId: token._id,
      enabledIntegrations: token.enabledIntegrations,
      billing: {
        accessAllowed,
        plan,
        requestCount: orgRequestCount,
        freeRequestLimit,
        remainingFreeRequests: Math.max(freeRequestLimit - orgRequestCount, 0),
        ...(!accessAllowed ? { message: "Your free trial is done. Upgrade to the $14.99/month unlimited plan to keep using Comie." } : {}),
      },
    };
  },
});

export const markTokenUsed = internalMutation({
  args: { tokenId: v.id("mcpTokens") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.tokenId, { lastUsedAt: Date.now() });
    return null;
  },
});

function generateMcpToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const encoded = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return `mcp_live_${encoded}`;
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
