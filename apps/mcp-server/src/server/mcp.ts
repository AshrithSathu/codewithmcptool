import { StreamableHTTPTransport } from "@hono/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Context } from "hono";
import type { Integration } from "../integrations/types.js";
import type { AuthVariables } from "./auth.js";
import type { HeaderRecord } from "./request-context.js";
import {
  requestIntegrationCacheKey,
  resolveRequestIntegrationNames,
} from "../tenants/request-integrations.js";
import type { IntegrationName } from "../tenants/tenant-config.js";

export async function createMcpServer(integrations: Integration[], enabledIntegrations?: IntegrationName[]) {
  const server = new McpServer({
    name: "postgres-mysql-convex-mcp-server",
    version: "0.1.0",
  });

  const enabledIntegrationSet = enabledIntegrations ? new Set(enabledIntegrations) : null;

  for (const integration of integrations) {
    if (enabledIntegrationSet && !enabledIntegrationSet.has(integration.name as IntegrationName)) {
      continue;
    }

    try {
      await integration.registerTools(server);
      console.log(
        JSON.stringify({ event: "integration_registered", integration: integration.name }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "integration_registration_failed",
          integration: integration.name,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }

  return server;
}

type McpSession = {
  server: McpServer;
  transport: StreamableHTTPTransport;
};

export function createMcpHandler(integrations: Integration[]) {
  const sessions = new Map<string, McpSession>();

  return async (c: Context<{ Variables: AuthVariables }>) => {
    const headers = c.req.header() as HeaderRecord;
    const tenantConfig = c.get("tenantConfig");
    const enabledIntegrations = resolveRequestIntegrationNames(headers, tenantConfig);
    const cacheKey = `${tenantConfig.workspaceId}:${requestIntegrationCacheKey(enabledIntegrations)}`;

    let session = sessions.get(cacheKey);

    if (!session) {
      const server = await createMcpServer(integrations, enabledIntegrations);
      const transport = new StreamableHTTPTransport();
      session = { server, transport };
      sessions.set(cacheKey, session);
    }

    if (!session.server.isConnected()) {
      await session.server.connect(session.transport);
    }

    return session.transport.handleRequest(c);
  };
}
