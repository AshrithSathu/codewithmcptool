import { StreamableHTTPTransport } from "@hono/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Context } from "hono";
import type { Integration } from "../integrations/types.js";

export async function createMcpServer(integrations: Integration[]) {
  const server = new McpServer({
    name: "postgres-mysql-convex-mcp-server",
    version: "0.1.0",
  });

  for (const integration of integrations) {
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

export function createMcpHandler(server: McpServer) {
  const transport = new StreamableHTTPTransport();

  return async (c: Context) => {
    if (!server.isConnected()) {
      await server.connect(transport);
    }

    return transport.handleRequest(c);
  };
}
