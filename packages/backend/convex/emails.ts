import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalAction, internalMutation } from "./_generated/server";

const resendApiUrl = "https://api.resend.com/emails";
const recentAttemptWindowMs = 60_000;

export const sendWelcomeEmail = action({
  args: {},
  returns: v.object({
    sent: v.boolean(),
    reason: v.optional(v.string()),
  }),
  handler: async (ctx): Promise<{ sent: boolean; reason?: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    if (!apiKey || !from) return { sent: false, reason: "missing_resend_config" };

    const recipient: WelcomeEmailRecipient | null = await ctx.runMutation(internal.emails.prepareWelcomeEmail, {
      tokenIdentifier: identity.tokenIdentifier,
    });
    if (!recipient) return { sent: false, reason: "already_sent_or_recent_attempt" };

    const appUrl = getAppUrl();
    const firstName = getFirstName(recipient.name);
    const replyTo = process.env.RESEND_REPLY_TO_EMAIL?.trim();
    const response = await fetch(resendApiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient.email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: "Welcome to Comie",
        html: renderWelcomeEmailHtml({ appUrl, firstName }),
        text: renderWelcomeEmailText({ appUrl, firstName }),
      }),
    });

    const responseText = await response.text();
    if (!response.ok) {
      await ctx.runMutation(internal.emails.markWelcomeEmailFailed, {
        userId: recipient.userId,
        error: `Resend ${response.status}: ${responseText.slice(0, 500)}`,
      });
      return { sent: false, reason: `resend_${response.status}` };
    }

    const result = parseJson(responseText) as { id?: string } | null;
    await ctx.runMutation(internal.emails.markWelcomeEmailSent, {
      userId: recipient.userId,
      resendId: result?.id,
    });

    return { sent: true };
  },
});

type WelcomeEmailRecipient = {
  userId: Id<"users">;
  email: string;
  name?: string;
};

type SubscriptionActiveEmailRecipient = {
  orgId: Id<"organizations">;
  email: string;
  name?: string;
  orgName: string;
};

export const sendSubscriptionActiveEmail = internalAction({
  args: { orgId: v.id("organizations") },
  returns: v.object({
    sent: v.boolean(),
    reason: v.optional(v.string()),
  }),
  handler: async (ctx, args): Promise<{ sent: boolean; reason?: string }> => {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    if (!apiKey || !from) return { sent: false, reason: "missing_resend_config" };

    const recipient: SubscriptionActiveEmailRecipient | null = await ctx.runMutation(
      internal.emails.prepareSubscriptionActiveEmail,
      { orgId: args.orgId },
    );
    if (!recipient) return { sent: false, reason: "already_sent_or_recent_attempt" };

    const appUrl = getAppUrl();
    const firstName = getFirstName(recipient.name);
    const replyTo = process.env.RESEND_REPLY_TO_EMAIL?.trim();
    const response = await fetch(resendApiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient.email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: "Comie Premium is active",
        html: renderSubscriptionActiveEmailHtml({ appUrl, firstName, orgName: recipient.orgName }),
        text: renderSubscriptionActiveEmailText({ appUrl, firstName, orgName: recipient.orgName }),
      }),
    });

    const responseText = await response.text();
    if (!response.ok) {
      await ctx.runMutation(internal.emails.markSubscriptionActiveEmailFailed, {
        orgId: recipient.orgId,
        error: `Resend ${response.status}: ${responseText.slice(0, 500)}`,
      });
      return { sent: false, reason: `resend_${response.status}` };
    }

    const result = parseJson(responseText) as { id?: string } | null;
    await ctx.runMutation(internal.emails.markSubscriptionActiveEmailSent, {
      orgId: recipient.orgId,
      resendId: result?.id,
    });

    return { sent: true };
  },
});

export const prepareWelcomeEmail = internalMutation({
  args: { tokenIdentifier: v.string() },
  returns: v.union(
    v.object({
      userId: v.id("users"),
      email: v.string(),
      name: v.optional(v.string()),
    }),
    v.null(),
  ),
  handler: async (ctx, args): Promise<WelcomeEmailRecipient | null> => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();
    if (!user?.email || user.welcomeEmailSentAt) return null;

    const now = Date.now();
    if (user.welcomeEmailLastAttemptAt && now - user.welcomeEmailLastAttemptAt < recentAttemptWindowMs) {
      return null;
    }

    await ctx.db.patch(user._id, { welcomeEmailLastAttemptAt: now });

    return {
      userId: user._id,
      email: user.email,
      ...(user.name ? { name: user.name } : {}),
    };
  },
});

export const markWelcomeEmailSent = internalMutation({
  args: {
    userId: v.id("users"),
    resendId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      welcomeEmailSentAt: Date.now(),
      ...(args.resendId ? { welcomeEmailResendId: args.resendId } : {}),
    });
    return null;
  },
});

export const markWelcomeEmailFailed = internalMutation({
  args: {
    userId: v.id("users"),
    error: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      welcomeEmailLastError: args.error,
    });
    return null;
  },
});

export const prepareSubscriptionActiveEmail = internalMutation({
  args: { orgId: v.id("organizations") },
  returns: v.union(
    v.object({
      orgId: v.id("organizations"),
      email: v.string(),
      name: v.optional(v.string()),
      orgName: v.string(),
    }),
    v.null(),
  ),
  handler: async (ctx, args): Promise<SubscriptionActiveEmailRecipient | null> => {
    const org = await ctx.db.get(args.orgId);
    if (!org || org.subscriptionActiveEmailSentAt) return null;

    const now = Date.now();
    if (org.subscriptionActiveEmailLastAttemptAt && now - org.subscriptionActiveEmailLastAttemptAt < recentAttemptWindowMs) {
      return null;
    }

    const user = await ctx.db.get(org.createdByUserId);
    if (!user?.email) return null;

    await ctx.db.patch(org._id, { subscriptionActiveEmailLastAttemptAt: now });

    return {
      orgId: org._id,
      email: user.email,
      ...(user.name ? { name: user.name } : {}),
      orgName: org.name,
    };
  },
});

export const markSubscriptionActiveEmailSent = internalMutation({
  args: {
    orgId: v.id("organizations"),
    resendId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orgId, {
      subscriptionActiveEmailSentAt: Date.now(),
      ...(args.resendId ? { subscriptionActiveEmailResendId: args.resendId } : {}),
    });
    return null;
  },
});

export const markSubscriptionActiveEmailFailed = internalMutation({
  args: {
    orgId: v.id("organizations"),
    error: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orgId, {
      subscriptionActiveEmailLastError: args.error,
    });
    return null;
  },
});

function getAppUrl() {
  return process.env.APP_URL?.trim().replace(/\/+$/, "") || "https://app.comie.dev";
}

function getFirstName(name: string | undefined) {
  return name?.trim().split(/\s+/, 1)[0] || "there";
}

function renderWelcomeEmailHtml(input: { appUrl: string; firstName: string }) {
  const appUrl = escapeHtml(input.appUrl);
  const firstName = escapeHtml(input.firstName);

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Welcome to Comie</title>
  </head>
  <body style="margin:0;background:#0b0b0c;color:#f5f5f4;font-family:Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0b0c;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;border:1px solid #27272a;border-radius:28px;background:#111113;overflow:hidden;">
            <tr>
              <td style="padding:34px 34px 18px;border-bottom:1px solid #27272a;">
                <div style="font-size:14px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1aa;margin-bottom:18px;">Comie</div>
                <h1 style="margin:0;font-size:34px;line-height:1.05;letter-spacing:-0.04em;color:#fafafa;font-weight:600;">Give your AI safe production context.</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:30px 34px 8px;">
                <p style="margin:0 0 18px;font-size:16px;line-height:1.65;color:#d4d4d8;">Hey ${firstName}, welcome to Comie.</p>
                <p style="margin:0 0 18px;font-size:16px;line-height:1.65;color:#d4d4d8;">Comie lets your AI inspect your production tools with read-only, scoped access, so it can debug incidents, analyze data, and answer operational questions without modifying your systems.</p>
                <div style="margin:28px 0;padding:18px;border:1px solid #303036;border-radius:18px;background:#17171a;">
                  <p style="margin:0 0 10px;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#a1a1aa;">Your starter access</p>
                  <p style="margin:0;font-size:15px;line-height:1.6;color:#f4f4f5;">Connect your stack, generate an MCP token, and use your first 50 MCP requests free. Upgrade only when you need unlimited access.</p>
                </div>
                <a href="${appUrl}/app" style="display:inline-block;margin:8px 0 28px;padding:13px 18px;border-radius:999px;background:#fafafa;color:#111113;text-decoration:none;font-weight:600;font-size:14px;">Open Comie</a>
                <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#a1a1aa;">Recommended first prompt:</p>
                <p style="margin:0 0 24px;padding:14px 16px;border-radius:14px;background:#0b0b0c;border:1px solid #27272a;color:#e4e4e7;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:1.5;">Which production issue should I investigate first?</p>
              </td>
            </tr>
            <tr>
              <td style="padding:22px 34px 30px;border-top:1px solid #27272a;color:#71717a;font-size:12px;line-height:1.6;">
                You received this because you signed up for Comie. If this was not you, you can ignore this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderWelcomeEmailText(input: { appUrl: string; firstName: string }) {
  return [
    `Hey ${input.firstName}, welcome to Comie.`,
    "",
    "Comie lets your AI inspect your production tools with read-only, scoped access, so it can debug incidents, analyze data, and answer operational questions without modifying your systems.",
    "",
    "Your starter access: connect your stack, generate an MCP token, and use your first 50 MCP requests free. Upgrade only when you need unlimited access.",
    "",
    `Open Comie: ${input.appUrl}/app`,
  ].join("\n");
}

function renderSubscriptionActiveEmailHtml(input: { appUrl: string; firstName: string; orgName: string }) {
  const appUrl = escapeHtml(input.appUrl);
  const firstName = escapeHtml(input.firstName);
  const orgName = escapeHtml(input.orgName);

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Comie Premium is active</title>
  </head>
  <body style="margin:0;background:#0b0b0c;color:#f5f5f4;font-family:Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0b0c;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;border:1px solid #27272a;border-radius:28px;background:#111113;overflow:hidden;">
            <tr>
              <td style="padding:34px;border-bottom:1px solid #27272a;background:linear-gradient(135deg,#17171a,#0b0b0c);">
                <div style="font-size:14px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1aa;margin-bottom:18px;">Comie Premium</div>
                <h1 style="margin:0;font-size:34px;line-height:1.05;letter-spacing:-0.04em;color:#fafafa;font-weight:600;">Unlimited MCP access is now active.</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:30px 34px 8px;">
                <p style="margin:0 0 18px;font-size:16px;line-height:1.65;color:#d4d4d8;">Hey ${firstName}, your ${orgName} workspace is now on Comie Premium.</p>
                <div style="margin:26px 0;padding:18px;border:1px solid #303036;border-radius:18px;background:#17171a;">
                  <p style="margin:0 0 10px;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#a1a1aa;">What changed</p>
                  <p style="margin:0;font-size:15px;line-height:1.6;color:#f4f4f5;">Your 50-request free cap is removed. Keep using Comie across your connected production tools with unlimited MCP requests.</p>
                </div>
                <a href="${appUrl}/app" style="display:inline-block;margin:8px 0 28px;padding:13px 18px;border-radius:999px;background:#fafafa;color:#111113;text-decoration:none;font-weight:600;font-size:14px;">Go to dashboard</a>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#a1a1aa;">Your billing is managed by Dodo Payments. You may also receive a payment receipt from Dodo separately.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:22px 34px 30px;border-top:1px solid #27272a;color:#71717a;font-size:12px;line-height:1.6;">
                Thanks for upgrading. We are building Comie for teams that want AI to understand production without handing it write access.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderSubscriptionActiveEmailText(input: { appUrl: string; firstName: string; orgName: string }) {
  return [
    `Hey ${input.firstName}, your ${input.orgName} workspace is now on Comie Premium.`,
    "",
    "Unlimited MCP access is active, so your 50-request free cap is removed.",
    "",
    "Your billing is managed by Dodo Payments. You may also receive a payment receipt from Dodo separately.",
    "",
    `Open Comie: ${input.appUrl}/app`,
  ].join("\n");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
