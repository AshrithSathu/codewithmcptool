import type { Integration } from "./types.js";
import { postgresIntegration } from "./postgres/index.js";
import { mysqlIntegration } from "./mysql/index.js";
import { convexIntegration } from "./convex/index.js";
import { posthogIntegration } from "./posthog/index.js";
import { redisIntegration } from "./redis/index.js";
import { mongodbIntegration } from "./mongodb/index.js";
import { sentryIntegration } from "./sentry/index.js";
import { railwayIntegration } from "./railway/index.js";
import { gcpLoggingIntegration } from "./gcp-logging/index.js";

export const integrations: Integration[] = [
  postgresIntegration,
  mysqlIntegration,
  convexIntegration,
  posthogIntegration,
  redisIntegration,
  mongodbIntegration,
  sentryIntegration,
  railwayIntegration,
  gcpLoggingIntegration,
];

export async function closeIntegrations() {
  for (const integration of [...integrations].reverse()) {
    try {
      await integration.close();
      console.log(
        JSON.stringify({ event: "integration_closed", integration: integration.name }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "integration_close_failed",
          integration: integration.name,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
}
