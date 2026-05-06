import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SqlAdapter } from "../types.js";
import { capQueryLimit, getQueryMaxLimit } from "../../security/limits.js";
import { validateReadOnlySql } from "../../security/sql-policy.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";

export function registerSqlQueryTool(server: McpServer, adapter: SqlAdapter) {
  const maxLimit = getQueryMaxLimit();
  const toolName = `${adapter.engine}_query`;

  server.registerTool(
    toolName,
    {
      description: `[${adapter.engine}] Execute a read-only SQL query. Only SELECT/WITH/EXPLAIN allowed.`,
      inputSchema: {
        query: z.string().min(1).describe("The SQL SELECT query to execute"),
        limit: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(`Optional row limit, capped at ${maxLimit}`),
      },
    },
    async (args: { query: string; limit?: number }) => {
      const startedAt = Date.now();
      let success = false;

      try {
        const validation = validateReadOnlySql(args.query);

        if (!validation.isValid) {
          return jsonContent({
            ok: false,
            engine: adapter.engine,
            error: validation.error,
          });
        }

        const effectiveLimit = capQueryLimit(args.limit, maxLimit);
        const result = await adapter.executeReadOnly(args.query, undefined, effectiveLimit);
        success = true;

        return jsonContent({
          ok: true,
          engine: adapter.engine,
          rowCount: result.rowCount,
          rows: result.rows,
          fields: result.fields,
          limit: effectiveLimit,
        });
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: adapter.engine,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        auditToolCall({
          toolName,
          engine: adapter.engine,
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}
