import { Hono } from "hono";
import { bearerTokenAuth, type AuthVariables } from "./auth.js";
import { registerHealthRoutes } from "./health.js";
import { createMcpHandler, createMcpServer } from "./mcp.js";
import { integrations } from "../integrations/registry.js";

export async function createApp() {
  const app = new Hono<{ Variables: AuthVariables }>();

  registerHealthRoutes(app, integrations);

  const mcpServer = await createMcpServer(integrations);

  app.use("/mcp", bearerTokenAuth());
  app.all("/mcp", createMcpHandler(mcpServer));

  app.notFound((c) => c.json({ ok: false, error: "Not found" }, 404));

  return app;
}
