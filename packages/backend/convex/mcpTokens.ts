/// <reference types="node" />

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { requireOrgMember } from "./lib/auth";
import { integrationId, mcpTokenPublicDoc } from "./lib/validators";

const tokenPrefixLength = 18;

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
    }),
    v.null(),
  ),
  handler: async (
    ctx,
    args,
  ): Promise<{ orgId: Id<"organizations">; tokenId: Id<"mcpTokens">; enabledIntegrations: Doc<"mcpTokens">["enabledIntegrations"] } | null> => {
    const expectedServiceSecret = process.env.MCP_CONVEX_SERVICE_SECRET;
    if (!expectedServiceSecret || args.serviceSecret !== expectedServiceSecret) return null;

    const tokenPrefix = args.token.slice(0, tokenPrefixLength);
    const secretHash = await sha256Hex(args.token);
    const tokenRecord: Doc<"mcpTokens"> | null = await ctx.runQuery(
      internal.mcpTokens.findValidTokenByHash,
      { tokenPrefix, secretHash },
    );
    if (!tokenRecord) return null;

    await ctx.runMutation(internal.mcpTokens.markTokenUsed, { tokenId: tokenRecord._id });

    return {
      orgId: tokenRecord.orgId,
      tokenId: tokenRecord._id,
      enabledIntegrations: tokenRecord.enabledIntegrations,
    };
  },
});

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
