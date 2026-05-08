import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { validateReadOnlyRedisCommand } from "../../security/redis-policy.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import { createRedisAdapter, type RedisAdapter } from "./adapter.js";
import { loadRedisConfigFromHeaders } from "./config.js";

export function registerRedisTools(server: McpServer) {
  registerRedisGetTool(server);
  registerRedisMgetTool(server);
  registerRedisScanTool(server);
  registerRedisKeysTool(server);
  registerRedisHgetallTool(server);
  registerRedisLrangeTool(server);
  registerRedisSmembersTool(server);
  registerRedisZrangeTool(server);
  registerRedisInfoTool(server);
}

function registerRedisGetTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_get",
    "[Redis/Cache] Get the value of a Redis key.",
    {
      key: z.string().min(1).describe("Redis key to retrieve."),
    },
    async (args: { key: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      key: args.key,
      value: redactSecrets(await executeValidatedRedisCommand(adapter, "GET", [args.key])),
    }),
  );
}

function registerRedisMgetTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_mget",
    "[Redis/Cache] Get the values of multiple Redis keys.",
    {
      keys: z.array(z.string().min(1)).min(1).max(100).describe("Redis keys to retrieve."),
    },
    async (args: { keys: string[] }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      keys: args.keys,
      values: redactSecrets(await executeValidatedRedisCommand(adapter, "MGET", args.keys)),
    }),
  );
}

function registerRedisScanTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_scan",
    "[Redis/Cache] Iterate Redis keys using cursor-based scanning. Prefer this over KEYS in production.",
    {
      cursor: z.string().default("0").describe("Cursor for pagination. Use 0 to start."),
      pattern: z.string().optional().describe("Optional key pattern, such as user:*"),
      count: z.number().int().positive().max(1_000).optional().describe("Scan count hint, capped at 1000."),
    },
    async (args: { cursor: string; pattern?: string; count?: number }, adapter) => {
      const commandArgs = [args.cursor];

      if (args.pattern) {
        commandArgs.push("MATCH", args.pattern);
      }

      if (args.count) {
        commandArgs.push("COUNT", String(args.count));
      }

      const result = await executeValidatedRedisCommand(adapter, "SCAN", commandArgs);

      return {
        ok: true,
        engine: adapter.engine,
        result: redactSecrets(result),
      };
    },
  );
}

function registerRedisKeysTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_keys",
    "[Redis/Cache] Find keys matching a pattern. Warning: KEYS can block Redis; use redis_scan for production workloads.",
    {
      pattern: z.string().min(1).describe("Key pattern, such as user:* or session:*"),
    },
    async (args: { pattern: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      pattern: args.pattern,
      warning: "Use redis_scan for production workloads. KEYS can block Redis.",
      keys: redactSecrets(await executeValidatedRedisCommand(adapter, "KEYS", [args.pattern])),
    }),
  );
}

function registerRedisHgetallTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_hgetall",
    "[Redis/Cache] Get all fields and values of a Redis hash.",
    {
      key: z.string().min(1).describe("Redis hash key."),
    },
    async (args: { key: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      key: args.key,
      hash: redactSecrets(await executeValidatedRedisCommand(adapter, "HGETALL", [args.key])),
    }),
  );
}

function registerRedisLrangeTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_lrange",
    "[Redis/Cache] Get elements from a Redis list by index range.",
    {
      key: z.string().min(1).describe("Redis list key."),
      start: z.number().int().describe("Start index, zero-based."),
      stop: z.number().int().describe("Stop index. Use -1 for the end of the list."),
    },
    async (args: { key: string; start: number; stop: number }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      key: args.key,
      range: [args.start, args.stop],
      elements: redactSecrets(
        await executeValidatedRedisCommand(adapter, "LRANGE", [
          args.key,
          String(args.start),
          String(args.stop),
        ]),
      ),
    }),
  );
}

function registerRedisSmembersTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_smembers",
    "[Redis/Cache] Get all members of a Redis set.",
    {
      key: z.string().min(1).describe("Redis set key."),
    },
    async (args: { key: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      key: args.key,
      members: redactSecrets(await executeValidatedRedisCommand(adapter, "SMEMBERS", [args.key])),
    }),
  );
}

function registerRedisZrangeTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_zrange",
    "[Redis/Cache] Get elements from a Redis sorted set by index range.",
    {
      key: z.string().min(1).describe("Redis sorted set key."),
      start: z.number().int().describe("Start index, zero-based."),
      stop: z.number().int().describe("Stop index. Use -1 for the end."),
      withScores: z.boolean().optional().describe("Include scores in the response."),
    },
    async (args: { key: string; start: number; stop: number; withScores?: boolean }, adapter) => {
      const commandArgs = [args.key, String(args.start), String(args.stop)];

      if (args.withScores) {
        commandArgs.push("WITHSCORES");
      }

      return {
        ok: true,
        engine: adapter.engine,
        key: args.key,
        range: [args.start, args.stop],
        withScores: Boolean(args.withScores),
        elements: redactSecrets(await executeValidatedRedisCommand(adapter, "ZRANGE", commandArgs)),
      };
    },
  );
}

function registerRedisInfoTool(server: McpServer) {
  registerAuditedRedisTool(
    server,
    "redis_info",
    "[Redis/Cache] Get Redis server information, optionally limited to a section.",
    {
      section: z
        .enum(["server", "clients", "memory", "persistence", "stats", "replication", "cpu", "commandstats", "cluster", "keyspace"])
        .optional()
        .describe("Optional INFO section."),
    },
    async (args: { section?: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      section: args.section,
      info: redactSecrets(await executeValidatedRedisCommand(adapter, "INFO", args.section ? [args.section] : [])),
    }),
  );
}

async function executeValidatedRedisCommand(
  adapter: RedisAdapter,
  command: string,
  args: readonly string[],
) {
  const validation = validateReadOnlyRedisCommand(command);

  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  return adapter.executeReadOnly(validation.command, args);
}

function registerAuditedRedisTool<TArgs extends Record<string, unknown>>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, adapter: RedisAdapter) => Promise<unknown>,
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
      let adapter: RedisAdapter | null = null;

      try {
        adapter = createRedisAdapter(loadRedisConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra)));
        const result = await handler(args as TArgs, adapter);
        success = Boolean(
          result && typeof result === "object" && "ok" in result && result.ok === true,
        );

        return jsonContent(result);
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: "redis",
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        await adapter?.close().catch(() => undefined);
        auditToolCall({
          toolName,
          engine: "redis",
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}
