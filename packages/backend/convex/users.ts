import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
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
    clerkUserId: v.string(),
    email: v.string(),
    emailVerified: v.boolean(),
    firstName: v.union(v.string(), v.null()),
    lastName: v.union(v.string(), v.null()),
    imageUrl: v.union(v.string(), v.null()),
    externalId: v.union(v.string(), v.null()),
    clerkLastSignInAt: v.union(v.string(), v.null()),
    clerkOrganizationId: v.union(v.string(), v.null()),
    clerkOrganizationRole: v.union(v.string(), v.null()),
    clerkOrganizationSlug: v.union(v.string(), v.null()),
    clerkCreatedAt: v.union(v.string(), v.null()),
    clerkUpdatedAt: v.union(v.string(), v.null()),
    clerkRawUser: v.any(),
    clerkRawAuthSession: v.any(),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const user = await ensureCurrentUser(ctx);
    const fullName = [args.firstName, args.lastName].filter(Boolean).join(" ").trim();
    const profileValues: {
      clerkUserId: string;
      email: string;
      emailVerified: boolean;
      firstName: string | null;
      lastName: string | null;
      name?: string;
      imageUrl: string | null;
      externalId: string | null;
      clerkLastSignInAt: string | null;
      clerkOrganizationId: string | null;
      clerkOrganizationRole: string | null;
      clerkOrganizationSlug: string | null;
      clerkCreatedAt: string | null;
      clerkUpdatedAt: string | null;
      clerkRawUser: unknown;
      clerkRawAuthSession: unknown;
      lastSeenAt: number;
    } = {
      clerkUserId: args.clerkUserId,
      email: args.email,
      emailVerified: args.emailVerified,
      firstName: args.firstName,
      lastName: args.lastName,
      imageUrl: args.imageUrl,
      externalId: args.externalId,
      clerkLastSignInAt: args.clerkLastSignInAt,
      clerkOrganizationId: args.clerkOrganizationId,
      clerkOrganizationRole: args.clerkOrganizationRole,
      clerkOrganizationSlug: args.clerkOrganizationSlug,
      clerkCreatedAt: args.clerkCreatedAt,
      clerkUpdatedAt: args.clerkUpdatedAt,
      clerkRawUser: args.clerkRawUser,
      clerkRawAuthSession: args.clerkRawAuthSession,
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

export const applyClerkWebhook = internalMutation({
  args: {
    webhookId: v.string(),
    payload: v.any(),
  },
  returns: v.object({ processed: v.boolean(), ignored: v.boolean() }),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("clerkWebhookEvents")
      .withIndex("by_webhook_id", (q) => q.eq("webhookId", args.webhookId))
      .unique();
    if (existing) return { processed: false, ignored: true };

    const now = Date.now();
    const eventType = readString(args.payload, ["type"]) ?? "unknown";
    const clerkUserId = readString(args.payload, ["data", "id"]);

    if (!eventType.startsWith("user.")) {
      await ctx.db.insert("clerkWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        processingStatus: "ignored",
        processedAt: now,
      });
      return { processed: false, ignored: true };
    }

    if (!clerkUserId) {
      await ctx.db.insert("clerkWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        processingStatus: "failed",
        error: "Missing Clerk user id",
        processedAt: now,
      });
      return { processed: false, ignored: false };
    }

    if (eventType === "user.deleted") {
      const user = await ctx.db
        .query("users")
        .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
        .unique();
      if (user) await ctx.db.patch(user._id, { deletedAt: now, lastSeenAt: now });
      await ctx.db.insert("clerkWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        clerkUserId,
        processingStatus: "processed",
        processedAt: now,
      });
      return { processed: true, ignored: false };
    }

    if (eventType !== "user.created" && eventType !== "user.updated") {
      await ctx.db.insert("clerkWebhookEvents", {
        webhookId: args.webhookId,
        eventType,
        clerkUserId,
        processingStatus: "ignored",
        processedAt: now,
      });
      return { processed: false, ignored: true };
    }

    const data = readRecord(args.payload, ["data"]);
    const email = getPrimaryEmail(data);
    const firstName = readString(data, ["first_name"]);
    const lastName = readString(data, ["last_name"]);
    const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();
    const patch = {
      clerkUserId,
      email,
      emailVerified: getPrimaryEmailVerified(data),
      firstName,
      lastName,
      ...(fullName ? { name: fullName } : {}),
      imageUrl: readString(data, ["image_url"]),
      externalId: readString(data, ["external_id"]),
      clerkLastSignInAt: readTimestamp(data, ["last_sign_in_at"]),
      clerkCreatedAt: readTimestamp(data, ["created_at"]),
      clerkUpdatedAt: readTimestamp(data, ["updated_at"]),
      clerkRawUser: data,
      lastSeenAt: now,
    };

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
      .unique();

    if (user) {
      await ctx.db.patch(user._id, patch);
    } else {
      await ctx.db.insert("users", {
        tokenIdentifier: `clerk:${clerkUserId}`,
        ...patch,
      });
    }

    await ctx.db.insert("clerkWebhookEvents", {
      webhookId: args.webhookId,
      eventType,
      clerkUserId,
      processingStatus: "processed",
      processedAt: now,
    });
    return { processed: true, ignored: false };
  },
});

function defaultWorkspaceName(name: string | undefined, email: string) {
  const owner = name?.trim() || email.split("@")[0]?.trim() || "My";
  return `${owner} workspace`;
}

function readRecord(value: unknown, path: string[]) {
  const result = readPath(value, path);
  return isRecord(result) ? result : {};
}

function readString(value: unknown, path: string[]) {
  const result = readPath(value, path);
  return typeof result === "string" && result.trim() ? result : null;
}

function readTimestamp(value: unknown, path: string[]) {
  const result = readPath(value, path);
  if (typeof result === "number" && Number.isFinite(result)) return new Date(result).toISOString();
  if (typeof result === "string" && result.trim()) return result;
  return null;
}

function readPath(value: unknown, path: string[]) {
  let current = value;
  for (const key of path) {
    if (!isRecord(current)) return null;
    current = current[key];
  }
  return current;
}

function getPrimaryEmail(data: Record<string, unknown>) {
  const emailAddresses = Array.isArray(data.email_addresses) ? data.email_addresses : [];
  const primaryEmailId = typeof data.primary_email_address_id === "string" ? data.primary_email_address_id : null;
  const primary = emailAddresses.find((email) => isRecord(email) && email.id === primaryEmailId) ?? emailAddresses[0];
  return isRecord(primary) && typeof primary.email_address === "string" ? primary.email_address : "";
}

function getPrimaryEmailVerified(data: Record<string, unknown>) {
  const emailAddresses = Array.isArray(data.email_addresses) ? data.email_addresses : [];
  const primaryEmailId = typeof data.primary_email_address_id === "string" ? data.primary_email_address_id : null;
  const primary = emailAddresses.find((email) => isRecord(email) && email.id === primaryEmailId) ?? emailAddresses[0];
  if (!isRecord(primary)) return false;
  const verification = primary.verification;
  return isRecord(verification) && verification.status === "verified";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
