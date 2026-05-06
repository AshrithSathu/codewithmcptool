# Postgres, MySQL, and Convex MCP SaaS Architecture

This document explains how to rebuild this repo as a standalone SaaS-oriented MCP server that supports Postgres and MySQL first, with Convex support added as a first-class non-SQL integration. It also includes a ready-to-paste prompt for a new coding agent working in a fresh repo.

The current repo is a Bun/TypeScript MCP server using `Hono`, `@hono/mcp`, `@modelcontextprotocol/sdk`, `pg`, Redis, BigQuery, GCP Logging, Iterable, Datadog, and Langfuse integrations. For the SaaS version, keep the integration style but make registration, health checks, shutdown, tenant config, and future tool additions more modular.

## Current Repo Summary

Current MCP bootstrap lives in `src/index.ts`.

```ts
const mcpServer = createMcpServer();
const transport = new StreamableHTTPTransport();

initializeTools(mcpServer, true);
await initializeAsyncTools(mcpServer);

app.all("/mcp", async (c) => {
  const token = c.req.header("Authorization")?.split(" ")[1];

  if (!token || token !== process.env.MCP_TOKEN?.trim()) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  if (!mcpServer.isConnected()) {
    await mcpServer.connect(transport);
  }

  return transport.handleRequest(c);
});
```

Current Postgres tool lives in `src/tools/query.ts`.

```ts
mcpServer.registerTool(
  "postgres_query",
  {
    description:
      "[PostgreSQL/Database] Execute a read-only SQL query. Only SELECT/WITH/EXPLAIN allowed.",
    inputSchema: queryInputSchema,
  },
  async (args: { query: string; limit?: number }) => {
    const validation = validateQuery(args.query);

    if (!validation.isValid) {
      return {
        content: [{ type: "text", text: `Error: ${validation.error}` }],
      };
    }

    const result = await executeQuery(args.query, undefined, args.limit);
    return {
      content: [{ type: "text", text: JSON.stringify(result.rows, null, 2) }],
    };
  }
);
```

Current Postgres client lives in `src/db/database.ts`.

```ts
pool = new Pool({
  host,
  port,
  database,
  user: process.env.DB_USER || "readonly_user",
  password: process.env.DB_PASSWORD || "",
  max: parseInt(process.env.DB_MAX_CONNECTIONS || "10"),
  statement_timeout: parseInt(process.env.QUERY_TIMEOUT_MS || "30000"),
});
```

The current repo already has good separation between `src/db/*` clients and `src/tools/*` MCP registrations. The main improvement is to convert that convention into a formal integration interface.

## Target Architecture

High-level flow:

```txt
MCP Client
  |
  v
HTTP /mcp Endpoint
  |
  v
Auth + Tenant Resolver
  |
  v
MCP Server + Tool Registry
  |
  v
Integration Modules
  |
  +-- postgres
  +-- mysql
  +-- convex
  +-- future tools
```

Recommended folder structure for a fresh repo:

```txt
src/
  index.ts
  server/
    app.ts
    auth.ts
    health.ts
    mcp.ts
    response.ts
  integrations/
    types.ts
    registry.ts
    shared/
      register-sql-query-tool.ts
    postgres/
      index.ts
      adapter.ts
      config.ts
    mysql/
      index.ts
      adapter.ts
      config.ts
    convex/
      index.ts
      adapter.ts
      config.ts
      tools.ts
  security/
    sql-policy.ts
    limits.ts
  tenants/
    tenant-config.ts
    tenant-resolver.ts
    tenant-config-store.ts
  tests/
    sql-policy.test.ts
```

## Package Manager

Use `pnpm` for the new SaaS repo.

Recommended starting commands:

```bash
pnpm init
pnpm add @hono/mcp @modelcontextprotocol/sdk hono zod pg mysql2 convex
pnpm add -D typescript tsx @types/node @types/pg vitest
```

Check the official docs before locking package versions:

```txt
@modelcontextprotocol/sdk docs: https://github.com/modelcontextprotocol/typescript-sdk
@hono/mcp docs: https://github.com/honojs/middleware/tree/main/packages/mcp
Hono docs: https://hono.dev
Postgres pg docs: https://node-postgres.com
mysql2 docs: https://sidorares.github.io/node-mysql2/docs
Convex JavaScript docs: https://docs.convex.dev/client/javascript
Convex HTTP client docs: https://docs.convex.dev/api/classes/browser.ConvexHttpClient
Convex queries docs: https://docs.convex.dev/functions/query-functions
```

## Integration Interface

Every tool provider should implement the same interface.

```ts
// src/integrations/types.ts
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export interface Integration {
  name: string;
  registerTools(server: McpServer): void | Promise<void>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void> | void;
}

export interface QueryResult {
  rowCount: number;
  rows: Record<string, unknown>[];
  fields?: Array<{
    name: string;
    type?: string | number;
  }>;
}

export interface SqlAdapter {
  engine: "postgres" | "mysql";
  executeReadOnly(query: string, params?: unknown[], limit?: number): Promise<QueryResult>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
```

Registry:

```ts
// src/integrations/registry.ts
import type { Integration } from "./types.js";
import { postgresIntegration } from "./postgres/index.js";
import { mysqlIntegration } from "./mysql/index.js";
import { convexIntegration } from "./convex/index.js";

export const integrations: Integration[] = [
  postgresIntegration,
  mysqlIntegration,
  convexIntegration,
];
```

Server registration:

```ts
for (const integration of integrations) {
  try {
    await integration.registerTools(mcpServer);
    console.log(`[server] registered ${integration.name}`);
  } catch (error) {
    console.error(`[server] failed to register ${integration.name}`, error);
  }
}
```

Generated health check:

```ts
app.get("/health/all", async (c) => {
  const results = await Promise.all(
    integrations.map(async (integration) => {
      try {
        return {
          name: integration.name,
          status: (await integration.healthCheck()) ? "ok" : "error",
        };
      } catch (error) {
        return {
          name: integration.name,
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        };
      }
    })
  );

  const allOk = results.every((result) => result.status === "ok");
  return c.json({ integrations: results }, allOk ? 200 : 503);
});
```

Generated shutdown:

```ts
async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down gracefully`);
  server.stop();

  for (const integration of integrations) {
    await integration.close();
  }

  process.exit(0);
}
```

## Shared MCP Responses

Avoid duplicating JSON response formatting in every tool.

```ts
// src/server/response.ts
export function jsonContent(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function errorContent(prefix: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text" as const, text: `${prefix}: ${message}` }],
  };
}
```

## SQL Read-Only Policy

Current validation is regex-based and works for a first version, but improve it by stripping comments and quoted strings before checking forbidden keywords.

```ts
// src/security/sql-policy.ts
const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "CREATE",
  "REPLACE",
  "GRANT",
  "REVOKE",
  "EXECUTE",
  "CALL",
  "MERGE",
  "UPSERT",
] as const;

function stripSqlComments(query: string) {
  return query.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripQuotedStrings(query: string) {
  return query
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:\\"|[^"])*"/g, '""')
    .replace(/`(?:``|[^`])*`/g, "``");
}

export function validateReadOnlySql(query: string) {
  if (!query || typeof query !== "string") {
    return { isValid: false, error: "Query must be a non-empty string." };
  }

  const stripped = stripQuotedStrings(stripSqlComments(query.trim()));
  const normalized = stripped.toUpperCase();

  if (!/^\s*(SELECT|WITH|EXPLAIN)\b/i.test(stripped)) {
    return {
      isValid: false,
      error: "Query must start with SELECT, WITH, or EXPLAIN.",
    };
  }

  const withoutTrailingSemicolon = stripped.replace(/;\s*$/, "");
  if (withoutTrailingSemicolon.includes(";")) {
    return {
      isValid: false,
      error: "Multiple SQL statements are not allowed.",
    };
  }

  for (const keyword of FORBIDDEN_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`, "i").test(normalized)) {
      return {
        isValid: false,
        error: `Query contains forbidden keyword: ${keyword}.`,
      };
    }
  }

  return { isValid: true };
}
```

Important: validation is only one layer. Also use read-only database users, read replicas where possible, transaction read-only mode, statement timeouts, max row limits, and audit logs.

## Shared SQL Query Tool Factory

This creates `postgres_query` and `mysql_query` from one function.

```ts
// src/integrations/shared/register-sql-query-tool.ts
import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SqlAdapter } from "../types.js";
import { validateReadOnlySql } from "../../security/sql-policy.js";
import { jsonContent } from "../../server/response.js";

export function registerSqlQueryTool(server: McpServer, adapter: SqlAdapter) {
  const maxLimit = parseInt(process.env.QUERY_MAX_LIMIT || "10000");

  server.registerTool(
    `${adapter.engine}_query`,
    {
      description: `[${adapter.engine}] Execute a read-only SQL query. Only SELECT/WITH/EXPLAIN allowed.`,
      inputSchema: {
        query: z.string().describe("The SQL SELECT query to execute"),
        limit: z.number().optional().describe(`Optional row limit, max ${maxLimit}`),
      },
    },
    async (args: { query: string; limit?: number }) => {
      const validation = validateReadOnlySql(args.query);

      if (!validation.isValid) {
        return jsonContent({ ok: false, error: validation.error });
      }

      const effectiveLimit = args.limit
        ? Math.min(Math.max(1, args.limit), maxLimit)
        : maxLimit;

      try {
        const result = await adapter.executeReadOnly(args.query, undefined, effectiveLimit);

        return jsonContent({
          ok: true,
          engine: adapter.engine,
          rowCount: result.rowCount,
          rows: result.rows,
          fields: result.fields,
          limit: effectiveLimit,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return jsonContent({ ok: false, engine: adapter.engine, error: message });
      }
    }
  );
}
```

## Postgres Adapter

Refactor current `src/db/database.ts` into a Postgres-specific adapter.

```ts
// src/integrations/postgres/adapter.ts
import { Pool } from "pg";
import type { QueryResultRow } from "pg";
import type { QueryResult, SqlAdapter } from "../types.js";

export interface PostgresConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
  maxConnections: number;
  queryTimeoutMs: number;
}

export function createPostgresAdapter(config: PostgresConfig): SqlAdapter {
  let pool: Pool | null = null;

  function getPool() {
    if (!pool) {
      pool = new Pool({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        max: config.maxConnections,
        statement_timeout: config.queryTimeoutMs,
        ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
        application_name: "mcp-saas-postgres",
      });
    }

    return pool;
  }

  return {
    engine: "postgres",

    async executeReadOnly(query, params, limit): Promise<QueryResult> {
      const client = await getPool().connect();

      try {
        await client.query("BEGIN READ ONLY");

        let finalQuery = query.trim().replace(/;\s*$/, "");
        if (limit && !/\bLIMIT\s+\d+/i.test(finalQuery)) {
          finalQuery = `${finalQuery} LIMIT ${limit}`;
        }

        const result = await client.query<QueryResultRow>(finalQuery, params);
        await client.query("COMMIT");

        return {
          rowCount: result.rowCount || result.rows.length,
          rows: result.rows,
          fields: result.fields.map((field) => ({
            name: field.name,
            type: field.dataTypeID,
          })),
        };
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },

    async healthCheck() {
      const result = await getPool().query("SELECT 1 AS connected");
      return result.rows[0]?.connected === 1;
    },

    async close() {
      if (pool) {
        await pool.end();
        pool = null;
      }
    },
  };
}
```

Integration wrapper:

```ts
// src/integrations/postgres/index.ts
import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createPostgresAdapter } from "./adapter.js";

const adapter = createPostgresAdapter({
  host: process.env.POSTGRES_HOST || "localhost",
  port: parseInt(process.env.POSTGRES_PORT || "5432"),
  database: process.env.POSTGRES_DATABASE || "postgres",
  user: process.env.POSTGRES_USER || "readonly_user",
  password: process.env.POSTGRES_PASSWORD || "",
  ssl: process.env.POSTGRES_SSL === "true",
  maxConnections: parseInt(process.env.POSTGRES_MAX_CONNECTIONS || "10"),
  queryTimeoutMs: parseInt(process.env.QUERY_TIMEOUT_MS || "30000"),
});

export const postgresIntegration: Integration = {
  name: "postgres",
  registerTools(server) {
    registerSqlQueryTool(server, adapter);
  },
  healthCheck() {
    return adapter.healthCheck();
  },
  close() {
    return adapter.close();
  },
};
```

## MySQL Adapter

Use `mysql2/promise`.

```ts
// src/integrations/mysql/adapter.ts
import mysql from "mysql2/promise";
import type { Pool } from "mysql2/promise";
import type { QueryResult, SqlAdapter } from "../types.js";

export interface MysqlConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
  maxConnections: number;
  queryTimeoutMs: number;
}

export function createMysqlAdapter(config: MysqlConfig): SqlAdapter {
  let pool: Pool | null = null;

  function getPool() {
    if (!pool) {
      pool = mysql.createPool({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        connectionLimit: config.maxConnections,
        connectTimeout: config.queryTimeoutMs,
        ssl: config.ssl ? {} : undefined,
      });
    }

    return pool;
  }

  return {
    engine: "mysql",

    async executeReadOnly(query, params, limit): Promise<QueryResult> {
      let finalQuery = query.trim().replace(/;\s*$/, "");
      if (limit && !/\bLIMIT\s+\d+/i.test(finalQuery)) {
        finalQuery = `${finalQuery} LIMIT ${limit}`;
      }

      const connection = await getPool().getConnection();

      try {
        await connection.query("SET SESSION TRANSACTION READ ONLY");
        await connection.beginTransaction();

        const [rows, fields] = await connection.query(finalQuery, params);
        await connection.commit();

        return {
          rowCount: Array.isArray(rows) ? rows.length : 0,
          rows: Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [],
          fields: Array.isArray(fields)
            ? fields.map((field) => ({
                name: field.name,
                type: field.type,
              }))
            : [],
        };
      } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
      } finally {
        connection.release();
      }
    },

    async healthCheck() {
      const [rows] = await getPool().query("SELECT 1 AS connected");
      return Array.isArray(rows);
    },

    async close() {
      if (pool) {
        await pool.end();
        pool = null;
      }
    },
  };
}
```

Integration wrapper:

```ts
// src/integrations/mysql/index.ts
import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createMysqlAdapter } from "./adapter.js";

const adapter = createMysqlAdapter({
  host: process.env.MYSQL_HOST || "localhost",
  port: parseInt(process.env.MYSQL_PORT || "3306"),
  database: process.env.MYSQL_DATABASE || "mysql",
  user: process.env.MYSQL_USER || "readonly_user",
  password: process.env.MYSQL_PASSWORD || "",
  ssl: process.env.MYSQL_SSL === "true",
  maxConnections: parseInt(process.env.MYSQL_MAX_CONNECTIONS || "10"),
  queryTimeoutMs: parseInt(process.env.QUERY_TIMEOUT_MS || "30000"),
});

export const mysqlIntegration: Integration = {
  name: "mysql",
  registerTools(server) {
    registerSqlQueryTool(server, adapter);
  },
  healthCheck() {
    return adapter.healthCheck();
  },
  close() {
    return adapter.close();
  },
};
```

## Convex Research Summary

Convex should not be modeled as a raw query database. Users define deployed Convex functions, then clients call those functions.

Relevant docs checked:

```txt
Convex JavaScript clients: https://docs.convex.dev/client/javascript
Convex query functions: https://docs.convex.dev/functions/query-functions
Convex reading data: https://docs.convex.dev/database/reading-data
Convex HTTP client API: https://docs.convex.dev/api/classes/browser.ConvexHttpClient
Convex actions: https://docs.convex.dev/functions/actions
Convex HTTP actions: https://docs.convex.dev/functions/http-actions
Convex limits: https://docs.convex.dev/production/state/limits
```

Key findings:

```txt
ConvexHttpClient works in Node.js and runtimes with fetch.
ConvexHttpClient is appropriate for server-side scripts, serverless functions, and non-reactive calls.
ConvexClient supports reactive subscriptions over WebSocket, but this MCP server should start with ConvexHttpClient.
Queries are read-only Convex functions that return serialized Convex values.
Queries are called with generated api references or untyped anyApi references.
For this SaaS, use anyApi because the server will not have each customer's generated convex/_generated/api files.
Convex function names map like api.myFunctions.myQuery to "myFunctions:myQuery".
Nested functions map like api.foo.myQueries.listMessages to "foo/myQueries:listMessages".
Mutations and actions can write data or trigger side effects, so keep them disabled by default.
Convex query and mutation execution time has limits, and function argument/return sizes are limited, so MCP output should be capped.
```

## Convex Integration Design

Convex should expose `convex_query` first.

Do not expose raw table scanning in the MCP server. Let the customer's Convex app define safe public query functions, then this MCP server calls them.

Install dependency:

```bash
pnpm add convex
```

Convex function reference helper:

```ts
// src/integrations/convex/adapter.ts
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";

export interface ConvexConfig {
  deploymentUrl: string;
  defaultAuthToken?: string;
  healthFunctionName?: string;
}

export function createConvexClient(config: ConvexConfig, authToken?: string) {
  return new ConvexHttpClient(config.deploymentUrl, {
    logger: false,
    auth: authToken || config.defaultAuthToken,
  });
}

export function getConvexFunctionRef(functionName: string) {
  const [modulePath, exportName = "default"] = functionName.split(":");

  if (!modulePath) {
    throw new Error("Convex functionName must include a module path.");
  }

  let ref: any = anyApi;
  for (const segment of modulePath.split("/")) {
    if (!segment) {
      throw new Error(`Invalid Convex module path: ${modulePath}`);
    }
    ref = ref[segment];
  }

  return ref[exportName];
}
```

Convex tool:

```ts
// src/integrations/convex/tools.ts
import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { jsonContent } from "../../server/response.js";
import { createConvexClient, getConvexFunctionRef } from "./adapter.js";
import type { ConvexConfig } from "./adapter.js";

export function registerConvexTools(server: McpServer, config: ConvexConfig) {
  server.registerTool(
    "convex_query",
    {
      description:
        "[Convex] Execute a deployed Convex query function. This does not accept raw SQL.",
      inputSchema: {
        functionName: z
          .string()
          .describe('Convex query name, e.g. "messages:list" or "admin/users:getById"'),
        args: z
          .record(z.unknown())
          .optional()
          .describe("Arguments passed to the Convex query function"),
        authToken: z
          .string()
          .optional()
          .describe("Optional end-user JWT forwarded to Convex auth"),
      },
    },
    async (args: {
      functionName: string;
      args?: Record<string, unknown>;
      authToken?: string;
    }) => {
      try {
        const client = createConvexClient(config, args.authToken);
        const fn = getConvexFunctionRef(args.functionName);
        const result = await client.query(fn, args.args ?? {});

        return jsonContent({
          ok: true,
          engine: "convex",
          functionName: args.functionName,
          result,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return jsonContent({
          ok: false,
          engine: "convex",
          functionName: args.functionName,
          error: message,
        });
      }
    }
  );
}
```

Convex integration wrapper:

```ts
// src/integrations/convex/index.ts
import type { Integration } from "../types.js";
import { createConvexClient, getConvexFunctionRef } from "./adapter.js";
import { registerConvexTools } from "./tools.js";

const config = {
  deploymentUrl: process.env.CONVEX_URL || "",
  defaultAuthToken: process.env.CONVEX_AUTH_TOKEN,
  healthFunctionName: process.env.CONVEX_HEALTH_FUNCTION || "health:check",
};

export const convexIntegration: Integration = {
  name: "convex",

  registerTools(server) {
    if (!config.deploymentUrl) {
      console.warn("[convex] CONVEX_URL is not set; skipping Convex tools");
      return;
    }

    registerConvexTools(server, config);
  },

  async healthCheck() {
    if (!config.deploymentUrl || !config.healthFunctionName) return false;
    const client = createConvexClient(config);
    const fn = getConvexFunctionRef(config.healthFunctionName);
    await client.query(fn, {});
    return true;
  },

  close() {
    // ConvexHttpClient does not require explicit shutdown for one-shot HTTP calls.
  },
};
```

Optional future tools:

```txt
convex_mutation: disabled by default because it writes data.
convex_action: disabled by default because actions may call external services and have side effects.
convex_http_action: optional proxy to customer-defined HTTP actions, also disabled by default.
```

## Tenant/SaaS Architecture

For launch, env vars are okay. For SaaS, move to workspace-scoped credentials.

Request flow:

```txt
Authorization: Bearer <workspace-token>
  |
  v
tenantResolver.resolve(token)
  |
  v
tenant config
  |
  v
enabled integrations and credentials
```

Tenant config shape:

```ts
export interface TenantConfig {
  workspaceId: string;
  enabledIntegrations: Array<"postgres" | "mysql" | "convex">;
  limits: {
    queryMaxLimit: number;
    queryTimeoutMs: number;
  };
  postgres?: {
    host: string;
    port: number;
    database: string;
    user: string;
    passwordSecretRef: string;
    ssl: boolean;
  };
  mysql?: {
    host: string;
    port: number;
    database: string;
    user: string;
    passwordSecretRef: string;
    ssl: boolean;
  };
  convex?: {
    deploymentUrl: string;
    defaultAuthSecretRef?: string;
    healthFunctionName?: string;
    allowedQueryFunctions?: string[];
  };
}
```

For production, customer credentials should be encrypted or stored in a secret manager. Do not store raw DB passwords in a plain application database.

## Security Requirements

Minimum requirements before public launch:

```txt
Use read-only DB users for Postgres and MySQL.
Prefer read replicas for SQL databases.
Use SQL validation and transaction read-only mode.
Add query max row limits.
Add statement/query timeouts.
Add per-workspace rate limits.
Add audit logs for every tool call.
Do not log database passwords, Convex auth tokens, or query results by default.
Keep Convex mutations/actions disabled unless explicitly enabled per workspace.
Allowlist Convex query function names per workspace if customers need stricter controls.
```

Audit log example:

```ts
console.log(
  JSON.stringify({
    event: "mcp_tool_executed",
    workspaceId,
    toolName,
    engine,
    durationMs,
    success: true,
  })
);
```

## Environment Variables

Fresh repo `.env.example`:

```env
PORT=8080
MCP_TOKEN=

QUERY_MAX_LIMIT=10000
QUERY_TIMEOUT_MS=30000

POSTGRES_HOST=
POSTGRES_PORT=5432
POSTGRES_DATABASE=
POSTGRES_USER=
POSTGRES_PASSWORD=
POSTGRES_SSL=false
POSTGRES_MAX_CONNECTIONS=10

MYSQL_HOST=
MYSQL_PORT=3306
MYSQL_DATABASE=
MYSQL_USER=
MYSQL_PASSWORD=
MYSQL_SSL=false
MYSQL_MAX_CONNECTIONS=10

CONVEX_URL=
CONVEX_AUTH_TOKEN=
CONVEX_HEALTH_FUNCTION=health:check
```

## Testing Plan

Use `vitest` in the new repo.

```ts
// tests/sql-policy.test.ts
import { describe, expect, test } from "vitest";
import { validateReadOnlySql } from "../src/security/sql-policy.js";

describe("validateReadOnlySql", () => {
  test("allows select", () => {
    expect(validateReadOnlySql("SELECT * FROM users").isValid).toBe(true);
  });

  test("allows with", () => {
    expect(validateReadOnlySql("WITH x AS (SELECT 1) SELECT * FROM x").isValid).toBe(true);
  });

  test("blocks delete", () => {
    expect(validateReadOnlySql("DELETE FROM users").isValid).toBe(false);
  });

  test("blocks multiple statements", () => {
    expect(validateReadOnlySql("SELECT 1; DROP TABLE users").isValid).toBe(false);
  });

  test("ignores forbidden words in strings", () => {
    expect(validateReadOnlySql("SELECT 'DELETE' AS word").isValid).toBe(true);
  });
});
```

## Launch Scope

Start with only these tools:

```txt
postgres_query
mysql_query
convex_query
```

Start with only these HTTP endpoints:

```txt
GET /health
GET /health/all
ALL /mcp
```

Defer these until after v1:

```txt
convex_mutation
convex_action
Redis
BigQuery
Datadog
GCP Logging
catalog query templates
team admin UI
billing UI
```

## Future Tool Expansion

Adding a new integration should only require a new folder and a registry entry.

```txt
src/integrations/new-tool/
  index.ts
  adapter.ts
  tools.ts
  config.ts
```

Then add it to:

```ts
// src/integrations/registry.ts
export const integrations = [
  postgresIntegration,
  mysqlIntegration,
  convexIntegration,
  newToolIntegration,
];
```

No changes should be needed in the server bootstrap.