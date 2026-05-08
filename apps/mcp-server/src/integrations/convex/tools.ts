import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { jsonToConvex } from "convex/values";
import type { JSONValue } from "convex/values";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import {
  fetchConvexDeployment,
  createConvexClient,
  getConvexFunctionRef,
  runConvexSystemQuery,
} from "./adapter.js";
import { loadConvexConfigFromHeaders, type ConvexConfig } from "./config.js";

type RawConvexLogEntry = {
  kind?: string;
  identifier?: string;
  udfType?: string;
  timestamp?: number;
  executionTime?: number;
  error?: unknown;
  logLines?: unknown[];
};

const QUERY_MODULE_PREAMBLE = 'import { query, internalQuery } from "convex:/_system/repl/wrappers.js";';

export function registerConvexTools(server: McpServer, config: ConvexConfig) {
  registerConvexQueryTool(server, config);
  registerConvexFunctionSpecTool(server, config);
  registerConvexTablesTool(server, config);
  registerConvexTableDataTool(server, config);
  registerConvexReadonlyQueryTool(server, config);
  registerConvexLogsTool(server, config);
  registerConvexSlowFunctionsTool(server, config);
  registerConvexEnvVarsTool(server, config);
}

function registerConvexQueryTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_query";

  server.registerTool(
    toolName,
    {
      description:
        "[Convex] Execute a deployed Convex query function. This does not accept raw SQL.",
      inputSchema: {
        functionName: z
          .string()
          .min(1)
          .describe('Convex query name, e.g. "messages:list" or "admin/users:getById"'),
        args: z
          .record(z.unknown())
          .optional()
          .describe("Arguments passed to the Convex query function"),
        authToken: z.string().optional().describe("Optional end-user JWT forwarded to Convex auth"),
      },
    },
    async (args: {
      functionName: string;
      args?: Record<string, unknown>;
      authToken?: string;
    }, extra) => {
      const startedAt = Date.now();
      let success = false;

      try {
        const requestConfig = loadConvexConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra));
        const client = createConvexClient(requestConfig, args.authToken);
        const fn = getConvexFunctionRef(args.functionName);
        const query = client.query as (fn: unknown, args: Record<string, unknown>) => Promise<unknown>;
        const result = await query(fn, args.args ?? {});
        success = true;

        return jsonContent({
          ok: true,
          engine: "convex",
          functionName: args.functionName,
          result: redactSecrets(result),
        });
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: "convex",
          functionName: args.functionName,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        auditToolCall({
          toolName,
          engine: "convex",
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}

function registerConvexFunctionSpecTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_function_spec";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] List deployed function metadata, including function identifiers, types, visibility, argument validators, and return validators.",
    {},
    async (_args, config) => {
      const functions = await runConvexSystemQuery(config, "_system/cli/modules:apiSpec", {});

      return {
        ok: true,
        engine: "convex",
        functions: redactSecrets(functions),
      };
    },
  );
}

function registerConvexTablesTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_tables";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] List tables with declared and inferred schema metadata.",
    {},
    async (_args, config) => {
      const schemaResponse = await runConvexSystemQuery(
        config,
        "_system/frontend/getSchemas",
        {},
      );
      const shapesResponse = await fetchConvexDeployment(config, "/api/shapes2");
      const inferredSchemas = (await shapesResponse.json()) as Record<string, unknown>;
      const declaredSchemas = parseDeclaredSchemas(schemaResponse);
      const tableNames = Array.from(
        new Set([...Object.keys(inferredSchemas), ...Object.keys(declaredSchemas)]),
      ).sort();

      const tables = Object.fromEntries(
        tableNames.map((tableName) => [
          tableName,
          {
            schema: declaredSchemas[tableName],
            inferredSchema: inferredSchemas[tableName],
          },
        ]),
      );

      return {
        ok: true,
        engine: "convex",
        tables: redactSecrets(tables),
      };
    },
  );
}

function registerConvexTableDataTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_table_data";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] Read a page of documents from a table, including Convex system tables such as _storage and _scheduled_functions.",
    {
      tableName: z.string().min(1).describe("The table to read from."),
      order: z.enum(["asc", "desc"]).optional().describe("Sort order. Defaults to asc."),
      cursor: z.string().optional().describe("Pagination cursor returned from a previous call."),
      limit: z
        .number()
        .int()
        .positive()
        .max(1_000)
        .optional()
        .describe(`Maximum documents to return. Defaults to ${config.maxPageSize}, capped at 1000.`),
    },
    async (args: { tableName: string; order?: "asc" | "desc"; cursor?: string; limit?: number }, config) => {
      const limit = Math.min(args.limit ?? config.maxPageSize, 1_000);
      const result = await runConvexSystemQuery(config, "_system/cli/tableData", {
        table: args.tableName,
        order: args.order ?? "asc",
        paginationOpts: {
          numItems: limit,
          cursor: args.cursor ?? null,
        },
      });

      return {
        ok: true,
        engine: "convex",
        tableName: args.tableName,
        limit,
        result: redactSecrets(result),
      };
    },
  );
}

function registerConvexReadonlyQueryTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_run_readonly_query";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] Run a one-off sandboxed read-only Convex query. It can read data but cannot write or access the network.",
    {
      query: z
        .string()
        .min(1)
        .describe(
          'Inline JS such as `await ctx.db.query("messages").take(5)` or a full module exporting `default query(...)`.',
        ),
      componentId: z.string().optional().describe("Optional mounted component ID."),
    },
    async (args: { query: string; componentId?: string }, config) => {
      const response = await fetchConvexDeployment(config, "/api/run_test_function", {
        method: "POST",
        body: JSON.stringify({
          adminKey: config.adminKey,
          args: {},
          bundle: {
            path: "testQuery.js",
            source: inlineQueryToQuerySource(args.query),
          },
          format: "convex_encoded_json",
          ...(args.componentId ? { componentId: args.componentId } : {}),
        }),
      });
      const result = (await response.json()) as Record<string, unknown>;

      if (result.status !== "success") {
        return {
          ok: false,
          engine: "convex",
          error: redactSecrets(result),
        };
      }

      return {
        ok: true,
        engine: "convex",
        result: redactSecrets(jsonToConvex(result.value as JSONValue)),
        logLines: redactSecrets(result.logLines ?? []),
      };
    },
  );
}

function registerConvexLogsTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_logs";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] Fetch a single page of recent Convex deployment logs. Use the returned cursor for the next page.",
    {
      cursor: z.number().optional().describe("Cursor in milliseconds. Use 0 to read from the beginning."),
      status: z.enum(["all", "success", "failure"]).optional().describe("Filter function completions by status."),
      entriesLimit: z.number().int().positive().max(1_000).optional().describe("Maximum entries to return."),
    },
    async (args: { cursor?: number; status?: "all" | "success" | "failure"; entriesLimit?: number }, config) => {
      const { entries, newCursor } = await fetchConvexLogs(config, args.cursor ?? 0);
      const filteredEntries = filterLogsByStatus(entries, args.status ?? "all");
      const limitedEntries = filteredEntries.slice(-Math.min(args.entriesLimit ?? 100, 1_000));

      return {
        ok: true,
        engine: "convex",
        newCursor,
        entries: redactSecrets(limitedEntries),
      };
    },
  );
}

function registerConvexSlowFunctionsTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_slow_functions";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] Summarize slow functions from recent Convex logs using execution time metadata.",
    {
      cursor: z.number().optional().describe("Cursor in milliseconds. Use 0 to read from the beginning."),
      entriesLimit: z.number().int().positive().max(1_000).optional().describe("Maximum raw log entries to inspect."),
      minDurationMs: z.number().nonnegative().optional().describe("Only include functions with max duration at or above this value."),
      functionType: z
        .enum(["all", "query", "mutation", "action", "http_action"])
        .optional()
        .describe("Optional function type filter. Defaults to all."),
    },
    async (args: {
      cursor?: number;
      entriesLimit?: number;
      minDurationMs?: number;
      functionType?: "all" | "query" | "mutation" | "action" | "http_action";
    }, config) => {
      const { entries, newCursor } = await fetchConvexLogs(config, args.cursor ?? 0);
      const limitedEntries = entries.slice(-Math.min(args.entriesLimit ?? 1_000, 1_000));
      const summary = summarizeSlowFunctions(
        limitedEntries,
        args.minDurationMs ?? 0,
        args.functionType ?? "all",
      );

      return {
        ok: true,
        engine: "convex",
        newCursor,
        inspectedEntries: limitedEntries.length,
        functions: summary,
      };
    },
  );
}

function registerConvexEnvVarsTool(server: McpServer, config: ConvexConfig) {
  const toolName = "convex_env_vars";

  registerAuditedConvexTool(
    server,
    toolName,
    "[Convex] List Convex environment variable names with values redacted. Values are never returned.",
    {},
    async (_args, config) => {
      const variables = await runConvexSystemQuery(
        config,
        "_system/cli/queryEnvironmentVariables",
        {},
      );
      const names = Array.isArray(variables)
        ? variables.map((variable) => {
            if (variable && typeof variable === "object" && "name" in variable) {
              return { name: String(variable.name), value: "[REDACTED]" };
            }

            return { name: "[UNKNOWN]", value: "[REDACTED]" };
          })
        : [];

      return {
        ok: true,
        engine: "convex",
        variables: names,
      };
    },
  );
}

function registerAuditedConvexTool<TArgs extends Record<string, unknown>>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, config: ConvexConfig) => Promise<unknown>,
) {
  server.registerTool(
    toolName,
    {
      description,
      inputSchema,
    },
    async (args, extra) => {
      const startedAt = Date.now();
      let success = false;

      try {
        const config = loadConvexConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra));
        const result = await handler(args as TArgs, config);
        success = isSuccessfulToolResult(result);
        return jsonContent(result);
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: "convex",
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        auditToolCall({
          toolName,
          engine: "convex",
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}

function parseDeclaredSchemas(schemaResponse: unknown) {
  if (!schemaResponse || typeof schemaResponse !== "object" || !("active" in schemaResponse)) {
    return {};
  }

  const active = schemaResponse.active;
  if (typeof active !== "string" || !active) {
    return {};
  }

  const parsed = JSON.parse(active) as { tables?: Array<Record<string, unknown> & { tableName?: string }> };
  const tables = parsed.tables ?? [];

  return Object.fromEntries(
    tables
      .filter((table) => typeof table.tableName === "string")
      .map((table) => [table.tableName as string, table]),
  );
}

async function fetchConvexLogs(config: ConvexConfig, cursor: number) {
  const response = await fetchConvexDeployment(
    config,
    `/api/stream_function_logs?cursor=${encodeURIComponent(String(cursor))}`,
    { method: "GET" },
  );
  const body = (await response.json()) as { entries?: RawConvexLogEntry[]; newCursor?: number };

  return {
    entries: Array.isArray(body.entries) ? body.entries : [],
    newCursor: typeof body.newCursor === "number" ? body.newCursor : cursor,
  };
}

function filterLogsByStatus(
  entries: RawConvexLogEntry[],
  status: "all" | "success" | "failure",
) {
  if (status === "all") {
    return entries;
  }

  return entries.filter((entry) => {
    if (entry.kind !== "Completion") return false;
    const hasError = entry.error !== undefined && entry.error !== null;
    return status === "failure" ? hasError : !hasError;
  });
}

function summarizeSlowFunctions(
  entries: RawConvexLogEntry[],
  minDurationMs: number,
  functionType: "all" | "query" | "mutation" | "action" | "http_action",
) {
  const grouped = new Map<string, { durations: number[]; failures: number; functionType: string }>();

  for (const entry of entries) {
    if (entry.kind !== "Completion" || typeof entry.executionTime !== "number") {
      continue;
    }

    const normalizedType = normalizeConvexFunctionType(entry.udfType);
    if (functionType !== "all" && normalizedType !== functionType) {
      continue;
    }

    const identifier = entry.identifier ?? "[unknown]";
    const durationMs = Math.ceil(entry.executionTime * 1_000);
    const existing = grouped.get(identifier) ?? {
      durations: [],
      failures: 0,
      functionType: normalizedType,
    };

    existing.durations.push(durationMs);
    if (entry.error !== undefined && entry.error !== null) {
      existing.failures += 1;
    }
    grouped.set(identifier, existing);
  }

  return Array.from(grouped.entries())
    .map(([functionName, stats]) => {
      const durations = [...stats.durations].sort((a, b) => a - b);
      const total = durations.reduce((sum, duration) => sum + duration, 0);
      const maxDurationMs = durations[durations.length - 1] ?? 0;

      return {
        functionName,
        functionType: stats.functionType,
        calls: durations.length,
        failures: stats.failures,
        avgDurationMs: Math.round(total / durations.length),
        p95DurationMs: percentile(durations, 0.95),
        maxDurationMs,
      };
    })
    .filter((summary) => summary.maxDurationMs >= minDurationMs)
    .sort((a, b) => b.p95DurationMs - a.p95DurationMs || b.maxDurationMs - a.maxDurationMs);
}

function normalizeConvexFunctionType(value: unknown) {
  const normalized = String(value ?? "unknown").toLowerCase();

  if (normalized === "query") return "query";
  if (normalized === "mutation") return "mutation";
  if (normalized === "action") return "action";
  if (normalized === "httpaction" || normalized === "http_action") return "http_action";

  return normalized;
}

function percentile(sortedValues: number[], percentileValue: number) {
  if (sortedValues.length === 0) {
    return 0;
  }

  const index = Math.max(0, Math.ceil(sortedValues.length * percentileValue) - 1);
  return sortedValues[index];
}

function inlineQueryToQuerySource(query: string) {
  const trimmedQuery = query.trim();

  if (looksLikeQueryModuleSource(trimmedQuery)) {
    return trimmedQuery.includes("convex:/_system/repl/wrappers.js")
      ? trimmedQuery
      : `${QUERY_MODULE_PREAMBLE}\n\n${trimmedQuery}`;
  }

  return `${QUERY_MODULE_PREAMBLE}

export default query({
  handler: async (ctx) => {
${indent(inlineQueryBody(trimmedQuery), 4)}
  },
});`;
}

function looksLikeQueryModuleSource(query: string) {
  return query.includes("export default") && /\b(?:query|internalQuery)\s*\(/.test(query);
}

function inlineQueryBody(query: string) {
  if (!isInlineExpression(query)) {
    return query;
  }

  return `return (${query.replace(/;$/, "")});`;
}

function isInlineExpression(query: string) {
  if (query.includes("\n")) return false;
  return !/^(const|let|var|if|for|while|switch|try|throw|return)\b/.test(query);
}

function indent(text: string, spaces: number) {
  const prefix = " ".repeat(spaces);
  return text.split("\n").map((line) => `${prefix}${line}`).join("\n");
}

function isSuccessfulToolResult(result: unknown) {
  return Boolean(result && typeof result === "object" && "ok" in result && result.ok === true);
}
