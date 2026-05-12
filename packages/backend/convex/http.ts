import { Webhook } from "standardwebhooks";
import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

const http = httpRouter();

http.route({
  path: "/dodo-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET?.trim() || process.env.DODO_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      return jsonResponse({ ok: false, error: "Dodo webhook secret is not configured" }, 500);
    }

    const payloadText = await request.text();
    const webhookId = request.headers.get("webhook-id") ?? "";
    const webhookSignature = request.headers.get("webhook-signature") ?? "";
    const webhookTimestamp = request.headers.get("webhook-timestamp") ?? "";

    try {
      await new Webhook(webhookSecret).verify(payloadText, {
        "webhook-id": webhookId,
        "webhook-signature": webhookSignature,
        "webhook-timestamp": webhookTimestamp,
      });
    } catch {
      return jsonResponse({ ok: false, error: "Invalid webhook signature" }, 401);
    }

    const payload = JSON.parse(payloadText) as unknown;
    const result = await ctx.runMutation(internal.billing.applyDodoWebhook, {
      webhookId: webhookId || crypto.randomUUID(),
      payload,
    });
    if (result.shouldSendSubscriptionActiveEmail && result.orgId) {
      await ctx.runAction(internal.emails.sendSubscriptionActiveEmail, { orgId: result.orgId });
    }

    return jsonResponse({ ok: true, received: true });
  }),
});

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default http;
