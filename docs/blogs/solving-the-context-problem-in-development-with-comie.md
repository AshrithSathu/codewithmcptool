---
title: "Solving the Context Problem in Development Environments with Comie"
description: "Why AI coding tools struggle without live system context, and how Comie gives them safe, read-only access to production data, logs, analytics, and infrastructure."
product: "Comie.dev"
audience: "engineering teams using AI coding assistants"
---

# Solving the Context Problem in Development Environments with Comie

AI coding assistants are very good at reading files, explaining functions, generating tests, and proposing fixes. But most development work does not fail because the assistant cannot understand a single file. It fails because the assistant cannot see the real system around the file.

The code says one thing. Production says another.

A developer asks:

> "Why are checkout requests timing out?"

The answer may be spread across a Sentry issue, Railway deployment logs, a Postgres table, a Redis cache key, a PostHog funnel, and a recent deployment. A normal coding assistant sees the repository. It does not automatically know which release is deployed, which cache key is stale, which database row is malformed, or which user path triggered the bug.

That is the context problem in modern development environments.

Comie is built to solve that problem. It connects AI development tools to the live read-side of your stack through one authenticated MCP server, so your assistant can investigate production behavior without needing dangerous write access.

## The context problem is bigger than the codebase

A local development environment is an incomplete copy of reality. It usually has:

- source code,
- local environment variables,
- test fixtures,
- mocked services,
- maybe a seed database,
- and old assumptions in a developer's head.

Production has:

- real users,
- real traffic patterns,
- real database shape,
- stale or hot cache keys,
- failed deploys,
- slow queries,
- background jobs,
- log spikes,
- observability events,
- and infrastructure limits.

When an AI assistant only has the repository, it can answer code questions. But it cannot confidently answer system questions such as:

- "Which deployment introduced this error?"
- "Is this endpoint failing for everyone or only one segment?"
- "Is Redis serving stale state?"
- "Did the database row actually get created?"
- "What did the production logs say after this release?"
- "Are users dropping before or after the failing action?"

Developers then become human copy-paste middleware. They copy logs from Railway, query Postgres manually, check Redis in another UI, inspect Sentry in a browser, paste snippets into chat, and ask the assistant to infer what happened.

That workflow is slow, lossy, and risky. The assistant sees fragments instead of the system.

## What Comie does

Comie is a hosted, SaaS-ready MCP server for production context. It exposes one authenticated MCP endpoint, `/mcp`, and turns multiple infrastructure and data sources into safe read-only tools that AI clients can call.

The current server supports read-side integrations for:

- PostgreSQL,
- MySQL,
- Redis,
- MongoDB,
- Convex,
- PostHog,
- Sentry,
- Railway,
- Google Cloud Logging.

Instead of teaching every AI client how to connect to every provider, Comie gives the assistant one consistent interface. You select the tools your workspace needs, generate an MCP token, and install Comie in clients such as Claude Code, Cursor, Codex, OpenCode, or any Streamable HTTP MCP client.

Example MCP client configuration:

```json
{
  "mcpServers": {
    "comie": {
      "url": "https://mcp.comie.dev/mcp",
      "headers": {
        "Authorization": "Bearer mcp_live_REVEAL_AND_COPY_FROM_MODAL",
        "X-MCP-Integrations": "postgres,redis,sentry,railway,posthog",
        "X-Postgres-Url": "postgres://readonly_user:PASSWORD@HOST:5432/app?sslmode=require",
        "X-Redis-Url": "rediss://readonly_user:PASSWORD@HOST:6379/0",
        "X-Sentry-Access-Token": "sntrys_...",
        "X-Sentry-Organization": "your-org",
        "X-Railway-Project-Token": "project-token",
        "X-PostHog-Host": "https://us.posthog.com",
        "X-PostHog-Project-Id": "12345",
        "X-PostHog-Personal-Api-Key": "phx_..."
      }
    }
  }
}
```

The important design choice is that provider credentials are request-scoped headers. For hosted SaaS usage, Comie does not need to permanently store a customer's database password or API key just to make a request. The client sends the integration credentials with each MCP request, and the server only exposes tools for the integrations enabled by the workspace and requested by the headers.

## How Comie changes the AI development loop

Without Comie, a developer asks an assistant to debug a production issue, then manually gathers context.

With Comie, the assistant can ask the system directly.

A developer can ask:

> "Investigate why checkout requests started timing out after the latest deploy. Check Sentry, Railway logs, Postgres order state, Redis cache, and PostHog drop-off. Summarize the likely root cause and show the evidence."

Comie gives the assistant tool access to investigate:

- `sentry_issues`, `sentry_issue_details`, `sentry_trace`, and `sentry_event_search` for production errors, traces, logs, profiles, and issue metadata.
- `railway_latest_deployment`, `railway_deployment_logs`, `railway_http_logs`, and `railway_variables` for deployment and runtime context.
- `postgres_query` or `mysql_query` for read-only database inspection.
- `redis_scan`, `redis_get`, `redis_hgetall`, and `redis_info` for cache state.
- `posthog_hogql_query` and `posthog_query` for user behavior and analytics.
- `gcp_logging_log_entries` for services running on Google Cloud.

The assistant can now produce an answer grounded in production evidence instead of guessing from code.

## Why MCP is the right abstraction

MCP, the Model Context Protocol, gives AI clients a standard way to call external tools. That matters because production context should not be hardcoded into one editor, one CLI, or one vendor-specific assistant.

Comie uses MCP as the interface between developer tools and production systems:

```txt
AI client -> Comie MCP endpoint -> read-only integration tools -> production systems
```

That makes the product portable. The same Comie server can work from Claude Code, Cursor, Codex, OpenCode, or another MCP-compatible client. The AI client does not need custom code for Sentry, Railway, Redis, Postgres, PostHog, or GCP Logging. It just sees tools.

## Read-only by design

The obvious risk with giving AI tools production access is safety. Comie is designed around read-only operations and scoped credentials.

For SQL databases, Comie only allows queries that start with:

- `SELECT`,
- `WITH`,
- `EXPLAIN`.

It rejects multiple statements and write/DDL keywords such as `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`, `TRUNCATE`, `GRANT`, and `REVOKE`. It also applies row limits and query timeouts. Postgres queries run in read-only transactions, and MySQL uses read-only transaction behavior as well.

Example safe query:

```sql
SELECT id, status, total_cents, created_at
FROM orders
WHERE user_id = 'user_123'
ORDER BY created_at DESC
LIMIT 20;
```

Example query that Comie rejects:

```sql
UPDATE orders SET status = 'paid' WHERE id = 'ord_123';
```

For Redis, Comie exposes fixed read tools such as:

- `redis_get`,
- `redis_mget`,
- `redis_scan`,
- `redis_hgetall`,
- `redis_lrange`,
- `redis_smembers`,
- `redis_zrange`,
- `redis_info`.

It rejects write and operational commands such as `SET`, `DEL`, `EXPIRE`, `FLUSHDB`, `CONFIG`, `EVAL`, and `SHUTDOWN`. It also warns that `redis_keys` can block production Redis and recommends `redis_scan` for production discovery.

For Sentry, Railway, Google Cloud Logging, PostHog, MongoDB, and Convex, Comie follows the same principle: expose the read paths needed for debugging, not mutation workflows.

## Production context without leaking secrets

Comie also includes secret redaction. Tool outputs pass through patterns that redact common tokens, authorization headers, API keys, private keys, JWTs, credential URLs, Railway tokens, PostHog keys, Google OAuth tokens, and other secret-looking values.

Railway variable tools intentionally return names with values redacted. Convex environment variable tools return names only. MCP analytics intentionally avoids capturing provider credentials, query text, query results, raw user agents, or MCP token values.

This does not replace good secret hygiene. Teams should still use read-only users, least-privilege provider scopes, network allowlists, replicas where possible, and short-lived credentials when available. But Comie makes the default workflow much safer than pasting production secrets and logs directly into an AI chat.

## Example: the assistant with and without Comie

### Without Comie

Developer:

> "Why is checkout timing out?"

Assistant:

> "Maybe the database query is slow. Can you paste logs? Can you paste the Sentry event? Can you check Redis? Can you confirm the deploy?"

The developer becomes the integration layer.

### With Comie

Developer:

> "Why is checkout timing out? Use Comie to inspect Sentry, Railway logs, Postgres, Redis, and PostHog. Only use read-only checks."

Assistant:

1. Searches unresolved Sentry issues for checkout timeouts.
2. Pulls latest issue details, tags, trace, and release.
3. Checks the latest Railway deployment and runtime logs for that release.
4. Runs a read-only Postgres query for affected order records.
5. Scans Redis for checkout/session/cache keys related to the affected user or order.
6. Queries PostHog for funnel drop-off and event timing.
7. Returns a root-cause hypothesis with evidence and suggested code fix.

That is the difference between code assistance and system assistance.

## The product use case

Comie is useful when your team wants AI tooling to answer production-aware engineering questions:

- Debugging incidents.
- Understanding user-specific failures.
- Reviewing deployment impact.
- Investigating slow queries.
- Finding stale cache state.
- Correlating errors with releases.
- Explaining analytics drop-offs.
- Onboarding engineers into unfamiliar systems.
- Giving an assistant enough context to propose a fix that matches reality.

It is not a replacement for Sentry, PostHog, Railway, Redis, Postgres, or Cloud Logging. It is the context layer that lets an AI development environment read from those systems through one controlled interface.

## Why this matters

The future of development is not just AI that writes code. It is AI that understands the system the code runs inside.

A coding assistant without production context can suggest plausible fixes. A coding assistant with Comie can investigate evidence, compare symptoms across tools, and make better engineering decisions.

Comie turns production context into a safe developer tool. It lets teams keep their observability, data, and infrastructure providers while giving AI assistants the missing context they need to debug real systems.

That is the problem Comie solves: not replacing your stack, but making your stack understandable inside the development environment.
