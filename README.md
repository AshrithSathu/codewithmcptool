# Data MCP Server

A standalone, SaaS-ready MCP server for secure read access across Postgres, MySQL, and Convex.

It exposes one authenticated MCP endpoint and a modular integration registry, so future data sources can be added by dropping in a new integration module and registering it.

## What It Does

- Runs as a Node.js TypeScript ESM server using Hono and the MCP TypeScript SDK.
- Exposes read-only Postgres and MySQL query tools with SQL validation, read-only transactions, row limits, and query timeouts.
- Exposes Convex admin-read tools for functions, schemas, tables, logs, slow function summaries, and sandboxed read-only queries.
- Keeps Convex mutations/actions disabled in v1.
- Uses bearer-token auth at `/mcp` through `MCP_TOKEN`.
- Keeps health checks and shutdown behavior generated from the integration registry.
- Adds audit logs for tool name, engine, duration, success, and workspace placeholder.

## Tools

| Tool | Purpose |
| --- | --- |
| `postgres_query` | Execute read-only Postgres SQL. Allows `SELECT`, `WITH`, and `EXPLAIN`. |
| `mysql_query` | Execute read-only MySQL SQL. Allows `SELECT`, `WITH`, and `EXPLAIN`. |
| `convex_query` | Call a deployed Convex query function by name. |
| `convex_function_spec` | List deployed Convex function metadata. |
| `convex_tables` | List Convex tables with declared and inferred schema metadata. |
| `convex_table_data` | Read one paginated page from a Convex table or system table. |
| `convex_run_readonly_query` | Run a sandboxed one-off Convex read-only query. |
| `convex_logs` | Fetch a page of recent Convex deployment logs. |
| `convex_slow_functions` | Summarize slow functions from recent Convex logs. |
| `convex_env_vars` | List Convex environment variable names with values redacted. |

## Quick Start

```sh
pnpm install
cp .env.example .env
```

Set at least:

```env
MCP_TOKEN=replace-with-a-long-random-token
```

Then add whichever integrations you want to use:

```env
POSTGRES_URL=postgres://readonly_user:password@host:5432/database?sslmode=require
MYSQL_URL=mysql://readonly_user:password@host:3306/database
CONVEX_URL=https://your-deployment.convex.cloud
CONVEX_DEPLOY_KEY=prod:your-deployment|...
```

Start locally:

```sh
pnpm dev
```

Check health:

```sh
curl http://localhost:8080/health
curl http://localhost:8080/health/all
```

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Run locally with `tsx`. |
| `pnpm build` | Compile TypeScript to `dist/`. |
| `pnpm start` | Run the compiled server with Node.js. |
| `pnpm test` | Run Vitest tests. |

## HTTP Endpoints

| Endpoint | Auth | Description |
| --- | --- | --- |
| `GET /health` | No | Basic server health. |
| `GET /health/all` | No | Runs all registered integration health checks. |
| `ALL /mcp` | Yes | Streamable HTTP MCP endpoint. |

The MCP endpoint requires:

```txt
Authorization: Bearer <MCP_TOKEN>
```

## MCP Client Config

Example streamable HTTP client config:

```json
{
  "mcpServers": {
    "data-mcp": {
      "url": "http://localhost:8080/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}"
      }
    }
  }
}
```

## Environment Variables

### Server

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port. Defaults to `8080`. |
| `MCP_TOKEN` | Bearer token required for `ALL /mcp`. |
| `WORKSPACE_ID` | v1 audit-log placeholder. Defaults to `v1-env`. |

### Query Limits

| Variable | Description |
| --- | --- |
| `QUERY_MAX_LIMIT` | Maximum SQL row limit. Defaults to `10000`. |
| `QUERY_TIMEOUT_MS` | Query timeout where supported. Defaults to `30000`. |

### Postgres

Use either a URL or individual fields. `POSTGRES_URL` wins, then `DATABASE_URL`, then individual fields.

| Variable | Description |
| --- | --- |
| `POSTGRES_URL` | Direct Postgres URL, for example `postgres://readonly_user:password@host:5432/db?sslmode=require`. |
| `DATABASE_URL` | Fallback Postgres URL if `POSTGRES_URL` is not set. |
| `POSTGRES_HOST` | Postgres host. |
| `POSTGRES_PORT` | Postgres port. Defaults to `5432`. |
| `POSTGRES_DATABASE` | Postgres database name. |
| `POSTGRES_USER` | Read-only Postgres user. |
| `POSTGRES_PASSWORD` | Postgres password. |
| `POSTGRES_SSL` | Set to `true` to enable SSL for individual-field config. |
| `POSTGRES_MAX_CONNECTIONS` | Postgres pool size. Defaults to `10`. |

### MySQL

Use either a URL or individual fields. `MYSQL_URL` wins over individual fields.

| Variable | Description |
| --- | --- |
| `MYSQL_URL` | Direct MySQL URL, for example `mysql://readonly_user:password@host:3306/db`. |
| `MYSQL_HOST` | MySQL host. |
| `MYSQL_PORT` | MySQL port. Defaults to `3306`. |
| `MYSQL_DATABASE` | MySQL database name. |
| `MYSQL_USER` | Read-only MySQL user. |
| `MYSQL_PASSWORD` | MySQL password. |
| `MYSQL_SSL` | Set to `true` to enable SSL for individual-field config. |
| `MYSQL_MAX_CONNECTIONS` | MySQL pool size. Defaults to `10`. |

### Convex

Convex is admin-first in this server. Set `CONVEX_URL` plus one key: `CONVEX_ADMIN_KEY` or `CONVEX_DEPLOY_KEY`.

| Variable | Description |
| --- | --- |
| `CONVEX_URL` | Convex deployment URL, such as `https://small-mouse-123.convex.cloud`. |
| `CONVEX_ADMIN_KEY` | Convex deployment admin/deploy key for broad read access. |
| `CONVEX_DEPLOY_KEY` | Alias for `CONVEX_ADMIN_KEY`; useful if pasting the dashboard deploy key directly. |
| `CONVEX_MAX_PAGE_SIZE` | Default page size for `convex_table_data`. Defaults to `100`, capped at `1000`. |
| `CONVEX_HEALTH_FUNCTION` | Convex query function used by health checks. Defaults to `health:check`. |
| `CONVEX_AUTH_TOKEN` | Optional app-user JWT for `convex_query` only when no admin key is set, or when passed per tool call. |

Get the Convex key from the Convex Dashboard:

1. Open the project.
2. Open the target deployment.
3. Go to `Deployment Settings`.
4. Open `URL and Deploy Key`.
5. Copy the deployment key into `CONVEX_DEPLOY_KEY` or `CONVEX_ADMIN_KEY`.

Convex deployment keys commonly look like `prod:deployment-name|...`, `dev:deployment-name|...`, or `deployment-name|...`. Treat this key like a production database password.

## SQL Safety Model

The SQL integrations are read-only by design.

- Only queries starting with `SELECT`, `WITH`, or `EXPLAIN` are allowed.
- Multiple statements are rejected.
- Write and DDL keywords such as `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, and `CREATE` are rejected.
- SQL comments are stripped before validation.
- Quoted strings are stripped before forbidden keyword checks, so `SELECT 'DELETE' AS word` is allowed.
- A `LIMIT` is added automatically when missing.
- Postgres runs queries inside `BEGIN READ ONLY`.
- MySQL runs queries inside a read-only transaction.

Validation is one layer. Use read-only DB users, read replicas, database permissions, query timeouts, and network allowlists.

## Convex Safety Model

Convex is not SQL. The broad read tools use Convex deployment admin-read surfaces that mirror Convex CLI and dashboard behavior.

- `convex_query` calls deployed query functions by name, such as `messages:list` or `admin/users:getById`.
- `convex_run_readonly_query` runs a sandboxed one-off query that can read data but cannot write or access the network.
- `convex_table_data` can read paginated raw table data if the admin key has access.
- `convex_logs` reads recent deployment logs, not full historical log archives.
- `convex_env_vars` returns names only. Values are always redacted.
- Convex mutations and actions are not exposed in v1.

Tool outputs pass through secret redaction for common token, password, API key, authorization, cookie, and credential fields. Redaction is a guardrail, not a substitute for avoiding secrets in app tables or logs.

For full historical logs and richer querying, configure Convex log streaming to a sink such as Axiom, Datadog, PostHog, or a webhook, then add that sink as a separate integration.

## Architecture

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
    registry.ts
    types.ts
    postgres/
    mysql/
    convex/
    shared/
  security/
    limits.ts
    redaction.ts
    sql-policy.ts
  tenants/
    tenant-config.ts
    tenant-resolver.ts
tests/
```

Adding a new integration should only require:

1. Create a folder under `src/integrations/<name>/`.
2. Implement the `Integration` interface.
3. Add it to `src/integrations/registry.ts`.

```ts
export interface Integration {
  name: string;
  registerTools(server: McpServer): void | Promise<void>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void> | void;
}
```

## Production Notes

- Store `MCP_TOKEN`, SQL passwords, and Convex keys in a secret manager.
- Use read-only SQL users and read replicas whenever possible.
- Treat `CONVEX_ADMIN_KEY` and `CONVEX_DEPLOY_KEY` as high-privilege secrets.
- Do not log secrets, query results, Convex tokens, or raw tool output by default.
- Add per-workspace rate limits before public SaaS launch.
- Move tenant credentials out of env vars into encrypted workspace-scoped config before multi-tenant production use.
