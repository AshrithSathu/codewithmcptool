import type { Env, Hono } from "hono";
import type { Integration } from "../integrations/types.js";

export function registerHealthRoutes<E extends Env>(app: Hono<E>, integrations: Integration[]) {
  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/health/all", async (c) => {
    const startedAt = Date.now();

    const results = await Promise.all(
      integrations.map(async (integration) => {
        const integrationStartedAt = Date.now();

        try {
          const ok = await integration.healthCheck();

          return {
            name: integration.name,
            ok,
            status: ok ? "ok" : "error",
            durationMs: Date.now() - integrationStartedAt,
          };
        } catch (error) {
          return {
            name: integration.name,
            ok: false,
            status: "error",
            durationMs: Date.now() - integrationStartedAt,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );

    const ok = results.every((result) => result.ok);

    return c.json(
      {
        ok,
        durationMs: Date.now() - startedAt,
        integrations: results,
      },
      ok ? 200 : 503,
    );
  });
}
