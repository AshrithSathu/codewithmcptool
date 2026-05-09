import { serve } from "@hono/node-server";
import { createApp } from "./server/app.js";
import { closeIntegrations } from "./integrations/registry.js";
import { getPort } from "./security/limits.js";
import { flushMcpAnalytics } from "./server/analytics.js";

const app = await createApp();
const port = getPort();

const server = serve({ fetch: app.fetch, port });

console.log(JSON.stringify({ event: "server_started", port }));

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(JSON.stringify({ event: "server_shutdown_started", signal }));

  const forceExit = setTimeout(() => {
    console.error(JSON.stringify({ event: "server_shutdown_timeout", signal }));
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async (error) => {
    try {
      if (error) {
        console.error(
          JSON.stringify({
            event: "server_close_failed",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }

      await closeIntegrations();
      await flushMcpAnalytics();
      clearTimeout(forceExit);
      console.log(JSON.stringify({ event: "server_shutdown_complete", signal }));
      process.exit(error ? 1 : 0);
    } catch (closeError) {
      clearTimeout(forceExit);
      console.error(
        JSON.stringify({
          event: "server_shutdown_failed",
          error: closeError instanceof Error ? closeError.message : String(closeError),
        }),
      );
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
