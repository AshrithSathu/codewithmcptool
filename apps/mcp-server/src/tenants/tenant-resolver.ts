import { timingSafeEqual } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { getEnvTenantConfig, type TenantConfig } from "./tenant-config.js";
import type { IntegrationName } from "./tenant-config.js";

type VerifyMcpTokenResult = {
  orgId: string;
  tokenId: string;
  enabledIntegrations: IntegrationName[];
  billing: {
    accessAllowed: boolean;
    plan: "free" | "premium";
    requestCount: number;
    freeRequestLimit: number;
    remainingFreeRequests: number;
    message?: string;
  };
} | null;

const verifyMcpToken = makeFunctionReference<
  "action",
  { token: string; serviceSecret: string },
  VerifyMcpTokenResult
>("mcpTokens:verifyMcpToken");

export interface TenantResolver {
  resolve(token: string): Promise<TenantConfig | null>;
}

export function createTenantResolver(): TenantResolver {
  const convexUrl = process.env.MCP_CONVEX_URL?.trim() || process.env.CONVEX_URL?.trim();
  const serviceSecret = process.env.MCP_CONVEX_SERVICE_SECRET?.trim();
  const convexClient = convexUrl && serviceSecret ? new ConvexHttpClient(convexUrl) : null;

  return {
    async resolve(token: string) {
      if (convexClient && serviceSecret) {
        const verified = await convexClient.action(verifyMcpToken, { token, serviceSecret });
        if (verified) {
          const envConfig = getEnvTenantConfig();
          return {
            ...envConfig,
            workspaceId: verified.orgId,
            authSource: "convex",
            enabledIntegrations: verified.enabledIntegrations,
            billing: verified.billing,
          };
        }
      }

      const expectedToken = process.env.MCP_TOKEN?.trim();

      if (!expectedToken || !safeTokenEqual(token, expectedToken)) {
        return null;
      }

      return getEnvTenantConfig();
    },
  };
}

function safeTokenEqual(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(actualBuffer, expectedBuffer);
}
