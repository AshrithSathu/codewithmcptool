# Data MCP Server

A standalone, SaaS-ready MCP server for secure read access across Postgres, MySQL, Redis, MongoDB, Convex, PostHog, Sentry, Railway, and Google Cloud Logging.

It exposes one authenticated MCP endpoint and a modular integration registry, so future data sources can be added by dropping in a new integration module and registering it.

## What It Does

- Runs as a Node.js TypeScript ESM server using Hono and the MCP TypeScript SDK.
- Exposes read-only Postgres and MySQL query tools with SQL validation, read-only transactions, row limits, and query timeouts.
- Exposes Redis read-only cache tools using an explicit command allowlist.
- Exposes MongoDB read-only database tools with query and aggregation policy checks.
- Exposes Convex admin-read tools for functions, schemas, tables, logs, slow function summaries, and sandboxed read-only queries.
- Exposes PostHog read-only API tools for HogQL, Query API objects, project metadata, schema, common resources, and project-scoped GET endpoints.
- Exposes Sentry read-only API tools for organizations, projects, teams, issues, events, releases, tags, project DSNs, traces, replays, profiles, attachments, and docs.
- Exposes Railway read-only API tools for token scope, workspaces, projects, services, environments, deployments, logs, variables, domains, TCP proxies, volumes, and regions.
- Exposes Google Cloud Logging read-only API tools for log searches, log names, buckets, views, logs-based metrics, and monitored resource descriptors.
- Keeps Convex mutations/actions disabled in v1.
- Uses bearer-token auth at `/mcp` through `MCP_TOKEN`.
- Supports request-scoped integration credentials through MCP client headers, so hosted users only see tools for integrations they configure.
- Keeps health checks and shutdown behavior generated from the integration registry.
- Adds audit logs for tool name, engine, duration, success, and workspace placeholder.

## Tools

| Tool | Purpose |
| --- | --- |
| `postgres_query` | Execute read-only Postgres SQL. Allows `SELECT`, `WITH`, and `EXPLAIN`. |
| `mysql_query` | Execute read-only MySQL SQL. Allows `SELECT`, `WITH`, and `EXPLAIN`. |
| `redis_get` | Get the value of a Redis key. |
| `redis_mget` | Get values for multiple Redis keys. |
| `redis_scan` | Iterate Redis keys with cursor-based pagination. Prefer this over `redis_keys`. |
| `redis_keys` | Find keys by pattern with a blocking-command warning. |
| `redis_hgetall` | Get all fields and values of a Redis hash. |
| `redis_lrange` | Get list elements by index range. |
| `redis_smembers` | Get all members of a Redis set. |
| `redis_zrange` | Get sorted set elements by index range. |
| `redis_info` | Get Redis server information. |
| `mongodb_find` | Find MongoDB documents with capped results. |
| `mongodb_aggregate` | Run a read-only MongoDB aggregation pipeline. |
| `mongodb_count` | Count MongoDB documents. |
| `mongodb_list_databases` | List visible MongoDB database names. |
| `mongodb_list_collections` | List collections in the configured MongoDB database. |
| `mongodb_collection_indexes` | List MongoDB collection indexes. |
| `mongodb_collection_schema` | Infer MongoDB field names and types from a sample. |
| `mongodb_db_stats` | Read configured MongoDB database stats. |
| `mongodb_explain` | Explain a MongoDB find or aggregation query. |
| `convex_query` | Call a deployed Convex query function by name. |
| `convex_function_spec` | List deployed Convex function metadata. |
| `convex_tables` | List Convex tables with declared and inferred schema metadata. |
| `convex_table_data` | Read one paginated page from a Convex table or system table. |
| `convex_run_readonly_query` | Run a sandboxed one-off Convex read-only query. |
| `convex_logs` | Fetch a page of recent Convex deployment logs. |
| `convex_slow_functions` | Summarize slow functions from recent Convex logs. |
| `convex_env_vars` | List Convex environment variable names with values redacted. |
| `posthog_hogql_query` | Execute a read-only HogQL query through PostHog's Query API. |
| `posthog_query` | Run a read-only PostHog Query API object, such as trends, funnels, paths, retention, events, or HogQL. |
| `posthog_query_status` | Read an async PostHog query status/result by query ID. |
| `posthog_project_info` | Read configured PostHog project metadata. |
| `posthog_schema` | Read event and property definitions for the configured project. |
| `posthog_resource_get` | List or retrieve common project resources such as dashboards, insights, feature flags, cohorts, persons, experiments, surveys, or session recordings. |
| `posthog_api_get` | GET a project-scoped private PostHog API endpoint. |
| `sentry_whoami` | Get the authenticated Sentry user for the configured token. |
| `sentry_organizations` | List Sentry organizations visible to the token. |
| `sentry_organization` | Get one Sentry organization by slug. |
| `sentry_projects` | List projects in a Sentry organization. |
| `sentry_project` | Get one project by slug or numeric ID. |
| `sentry_teams` | List teams in a Sentry organization. |
| `sentry_releases` | List recent Sentry releases in an organization or project. |
| `sentry_issues` | Search grouped Sentry issues. |
| `sentry_issue` | Get one Sentry issue. |
| `sentry_issue_details` | Get an issue plus latest event, external links, related replay IDs, and existing Seer/autofix state. |
| `sentry_issue_events` | List events for a Sentry issue. |
| `sentry_issue_event` | Get a specific event for a Sentry issue. |
| `sentry_issue_tag_values` | Get tag value distribution for a Sentry issue. |
| `sentry_issue_external_links` | Get external tracker links attached to a Sentry issue. |
| `sentry_issue_autofix_state` | Read existing Seer/autofix state without starting analysis. |
| `sentry_issue_replay_ids` | Find replay IDs related to a Sentry issue. |
| `sentry_project_dsns` | List Sentry project client keys and DSNs. |
| `sentry_event_search` | Search Sentry events, logs, spans, profiles, metrics, counts, and aggregations. |
| `sentry_tags` | List searchable Sentry tags/fields for issue or event searches. |
| `sentry_trace_meta` | Get high-level trace metadata. |
| `sentry_trace` | Get trace span tree data by trace ID. |
| `sentry_replays` | Search Sentry session replays. |
| `sentry_replay` | Get one Sentry replay by ID. |
| `sentry_replay_recording_segments` | Get raw replay recording segments. |
| `sentry_event_attachments` | List attachment metadata for an event. |
| `sentry_event_attachment` | Download one event attachment with byte caps. |
| `sentry_profile_flamegraph` | Get CPU profiling flamegraph data for a transaction. |
| `sentry_profile` | Get one transaction profile by profile ID. |
| `sentry_profile_chunk` | Get one continuous profile chunk. |
| `sentry_resource` | Resolve common Sentry resources by URL or type and ID. |
| `sentry_docs_search` | Search Sentry documentation. |
| `sentry_doc` | Fetch raw markdown for a Sentry documentation page. |
| `railway_token_info` | Verify the Railway token and return account, workspace, or project-token scope information. |
| `railway_whoami` | Get the authenticated Railway account for account/OAuth tokens. |
| `railway_project_token_scope` | Get project and environment IDs for a Railway project token. |
| `railway_workspace` | Get a Railway workspace and member list. |
| `railway_regions` | List available Railway regions. |
| `railway_projects` | List Railway projects visible to the token. |
| `railway_project` | Get one Railway project with services and environments. |
| `railway_project_members` | List members for a Railway project. |
| `railway_services` | List services for a Railway project. |
| `railway_service` | Get one Railway service. |
| `railway_service_instance` | Get service settings for an environment. |
| `railway_service_limits` | Get resource limits for a service instance. |
| `railway_environments` | List project environments. |
| `railway_environment` | Get one environment with service instances. |
| `railway_deployments` | List deployments for a service in an environment. |
| `railway_latest_deployment` | Get the latest successful deployment for a service in an environment. |
| `railway_deployment` | Get one deployment by ID. |
| `railway_build_logs` | Read build logs for a deployment. |
| `railway_deployment_logs` | Read runtime logs for a deployment. |
| `railway_environment_logs` | Read logs across all services in an environment. |
| `railway_http_logs` | Read HTTP request logs for a deployment. |
| `railway_variables` | List variable names with values redacted. |
| `railway_variables_for_deployment` | List rendered deployment variables with values redacted. |
| `railway_domains` | List Railway-provided and custom domains for a service. |
| `railway_custom_domain` | Get custom domain DNS and certificate status. |
| `railway_custom_domain_available` | Check whether a custom domain is available. |
| `railway_tcp_proxies` | List TCP proxies for a service in an environment. |
| `railway_volumes` | List project volumes. |
| `railway_volume_instance` | Get one volume instance. |
| `railway_volume_backups` | List volume instance backups. |
| `railway_volume_backup_schedules` | List volume backup schedules. |
| `gcp_logging_auth_info` | Show configured Google Cloud Logging project, location, auth mode, and API base without secrets. |
| `gcp_logging_log_entries` | Search Cloud Logging entries with Logging query language through `entries:list`. |
| `gcp_logging_log_names` | List log names for a project, folder, organization, billing account, or explicit resource list. |
| `gcp_logging_buckets` | List log buckets for a location, including `locations/-` for all locations. |
| `gcp_logging_bucket` | Get one log bucket by full resource name or project/location/bucket ID. |
| `gcp_logging_views` | List log views in a bucket. |
| `gcp_logging_view` | Get one log view by full resource name or project/location/bucket/view ID. |
| `gcp_logging_log_metrics` | List logs-based metrics for a project. |
| `gcp_logging_monitored_resource_descriptors` | List monitored resource descriptors for discovering `resource.type` filter values. |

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
REDIS_URL=redis://readonly_user:password@host:6379/0
MONGODB_URI=mongodb+srv://readonly_user:password@cluster.mongodb.net/app?retryWrites=false
MONGODB_DATABASE=app
CONVEX_URL=https://your-deployment.convex.cloud
CONVEX_DEPLOY_KEY=prod:your-deployment|...
POSTHOG_HOST=https://us.posthog.com
POSTHOG_PROJECT_ID=12345
POSTHOG_PERSONAL_API_KEY=phx_...
SENTRY_ACCESS_TOKEN=sntrys_...
SENTRY_ORGANIZATION_SLUG=your-sentry-org
RAILWAY_TOKEN=railway_...
RAILWAY_PROJECT_ID=project-id
RAILWAY_ENVIRONMENT_ID=environment-id
RAILWAY_SERVICE_ID=service-id
GCP_LOGGING_PROJECT_ID=my-gcp-project
GCP_LOGGING_ACCESS_TOKEN=ya29...
GCP_LOGGING_LOCATION=global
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

Railway deployment notes are in `apps/mcp-server/docs/railway-deploy.md`.

GitHub Actions CI runs on every push and pull request. It installs dependencies, builds TypeScript, runs tests, and verifies the Docker image builds.

## Deploy On Railway

Railway is the recommended hosted target for this project because it runs the app as a normal Node.js/Docker service. That means all integrations work without a runtime rewrite: Postgres, MySQL, Redis, MongoDB, Convex, PostHog, Sentry, Railway, and Google Cloud Logging.

The repository includes `railway.json` for Dockerfile-based deploys and `/health` health checks.

Minimum Railway service variables:

```env
MCP_TOKEN=replace-with-a-long-random-token
PORT=8080
```

For hosted SaaS testing, pass user-owned integration credentials through MCP client headers instead of storing them in Railway variables.

Deploy from the Railway dashboard by connecting this repository. Railway can automatically deploy the connected branch whenever you push to GitHub.

If you want CI to block bad deployments, deploy from a protected branch such as `main` and require the `CI / Build And Test` check before merging. Direct pushes to the Railway-connected branch may still trigger Railway even if CI later fails.

You can also deploy manually with the Railway CLI:

```sh
railway link
railway up
```

After generating a public domain, the MCP URL is:

```txt
https://<your-railway-domain>/mcp
```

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
    "comie": {
      "url": "http://localhost:8080/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}"
      }
    }
  }
}
```

For hosted SaaS usage, keep `Authorization` as the auth token for this MCP server and pass user-owned integration credentials as headers. The server uses those headers request-by-request and does not need to store the user's database/API keys.

Example PostHog-only config:

```json
{
  "mcpServers": {
    "comie": {
      "url": "https://your-domain.example/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}",
        "X-MCP-Integrations": "posthog",
        "X-PostHog-Host": "https://us.posthog.com",
        "X-PostHog-Project-Id": "12345",
        "X-PostHog-Personal-Api-Key": "phx_..."
      }
    }
  }
}
```

Example Postgres, Redis, and PostHog config:

```json
{
  "mcpServers": {
    "comie": {
      "url": "https://your-domain.example/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}",
        "X-MCP-Integrations": "postgres,redis,posthog",
        "X-Postgres-Url": "postgres://readonly_user:password@host:5432/database?sslmode=require",
        "X-Redis-Url": "redis://readonly_user:password@host:6379/0",
        "X-PostHog-Host": "https://us.posthog.com",
        "X-PostHog-Project-Id": "12345",
        "X-PostHog-Personal-Api-Key": "phx_..."
      }
    }
  }
}
```

Example Google Cloud Logging config with a short-lived OAuth token:

```json
{
  "mcpServers": {
    "comie": {
      "url": "https://your-domain.example/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_TOKEN}",
        "X-MCP-Integrations": "gcp-logging",
        "X-GCP-Project-Id": "my-gcp-project",
        "X-GCP-Access-Token": "ya29...",
        "X-GCP-Logging-Location": "global"
      }
    }
  }
}
```

For local-only service account auth, replace `X-GCP-Access-Token` with `X-GCP-Logging-Service-Account-Key-Base64` containing base64-encoded service account JSON. Do not store that key in the hosted SaaS database.

`X-MCP-Integrations` is optional. If omitted, the server enables every integration that has enough config from request headers or env vars. If present, it restricts the visible tool list to the named integrations. MCP clients should send these headers on every request. Secrets should go in headers, not URL query parameters.

Supported request headers:

| Header | Description |
| --- | --- |
| `X-MCP-Integrations` | Optional comma-separated allowlist: `postgres`, `mysql`, `redis`, `mongodb`, `convex`, `posthog`, `sentry`, `railway`, `gcp-logging`. |
| `X-Query-Timeout-Ms` | Optional per-request SQL timeout override, capped at `60000`. |
| `X-Postgres-Url` | Direct Postgres URL. Alternative to individual Postgres fields. |
| `X-Postgres-Host` | Postgres host. |
| `X-Postgres-Port` | Postgres port. |
| `X-Postgres-Database` | Postgres database. |
| `X-Postgres-User` | Read-only Postgres user. |
| `X-Postgres-Password` | Postgres password. |
| `X-Postgres-SSL` | Set to `true` to enable SSL. |
| `X-MySQL-Url` | Direct MySQL URL. Alternative to individual MySQL fields. |
| `X-MySQL-Host` | MySQL host. |
| `X-MySQL-Port` | MySQL port. |
| `X-MySQL-Database` | MySQL database. |
| `X-MySQL-User` | Read-only MySQL user. |
| `X-MySQL-Password` | MySQL password. |
| `X-MySQL-SSL` | Set to `true` to enable SSL. |
| `X-Redis-Url` | Direct Redis URL, such as `redis://user:password@host:6379/0` or `rediss://...`. |
| `X-Redis-Host` | Redis host. |
| `X-Redis-Port` | Redis port. |
| `X-Redis-Username` | Redis ACL username. |
| `X-Redis-Password` | Redis password. |
| `X-Redis-Database` | Redis database number. |
| `X-Redis-TLS` | Set to `true` to use `rediss://` when not passing `X-Redis-Url`. |
| `X-Redis-Connect-Timeout-Ms` | Redis connection timeout, capped at `60000`. |
| `X-MongoDB-Uri` | Direct MongoDB URI, such as `mongodb+srv://readonly_user:password@cluster.mongodb.net/app?retryWrites=false`. |
| `X-MongoDB-Database` | MongoDB database name. |
| `X-MongoDB-Max-Documents` | Per-tool document cap, capped at `1000`. |
| `X-MongoDB-Query-Timeout-Ms` | MongoDB query timeout, capped at `60000`. |
| `X-MongoDB-Connect-Timeout-Ms` | MongoDB connection timeout, capped at `60000`. |
| `X-MongoDB-Max-Pool-Size` | MongoDB pool size, capped at `100`. |
| `X-Convex-Url` | Convex deployment URL. |
| `X-Convex-Admin-Key` | Convex deployment admin/deploy key. |
| `X-Convex-Deploy-Key` | Alias for `X-Convex-Admin-Key`. |
| `X-Convex-Auth-Token` | Optional app-user JWT for public Convex query calls. |
| `X-PostHog-Host` | PostHog private API host, such as `https://us.posthog.com`. |
| `X-PostHog-Project-Id` | Numeric PostHog project ID. |
| `X-PostHog-Personal-Api-Key` | PostHog personal API key for private API reads. |
| `X-PostHog-Api-Key` | Alias for `X-PostHog-Personal-Api-Key`. |
| `X-Sentry-Access-Token` | Sentry user auth token with read scopes. |
| `X-Sentry-Auth-Token` | Alias for `X-Sentry-Access-Token`. |
| `X-Sentry-Token` | Alias for `X-Sentry-Access-Token`. |
| `X-Sentry-Organization` | Default Sentry organization slug for organization-scoped tools. |
| `X-Sentry-Organization-Slug` | Alias for `X-Sentry-Organization`. |
| `X-Sentry-Api-Base` | Optional Sentry API base. Defaults to `https://sentry.io`. |
| `X-Sentry-Host` | Alias for `X-Sentry-Api-Base`; accepts `sentry.io`, `us.sentry.io`, or a self-hosted origin. |
| `X-Sentry-Region-Url` | Optional Sentry SaaS regional URL for organization-scoped reads, such as `https://us.sentry.io`. |
| `X-Sentry-Max-Results` | Sentry result cap, capped at `100`. |
| `X-Sentry-Timeout-Ms` | Sentry request timeout, capped at `60000`. |
| `X-Railway-Token` | Railway account, workspace, or OAuth token. Sent to Railway as `Authorization: Bearer`. |
| `X-Railway-Project-Token` | Railway project token. Sent to Railway as `Project-Access-Token`. Use this instead of `X-Railway-Token` for project tokens. |
| `X-Railway-Token-Type` | Optional value `project` when passing a project token through `X-Railway-Token`. Prefer `X-Railway-Project-Token`. |
| `X-Railway-Api-Base` | Optional Railway GraphQL endpoint. Defaults to `https://backboard.railway.com/graphql/v2`. |
| `X-Railway-Workspace-Id` | Default Railway workspace ID for workspace-scoped token reads. |
| `X-Railway-Project-Id` | Default Railway project ID for project-scoped tools. |
| `X-Railway-Environment-Id` | Default Railway environment ID for environment-scoped tools. |
| `X-Railway-Service-Id` | Default Railway service ID for service-scoped tools. |
| `X-Railway-Max-Results` | Railway result cap, capped at `100`. |
| `X-Railway-Log-Limit` | Railway log line cap, capped at `1000`. |
| `X-Railway-Timeout-Ms` | Railway request timeout, capped at `60000`. |
| `X-GCP-Project-Id` | Default Google Cloud project ID for Logging reads. Aliases: `X-GCP-Logging-Project-Id`, `X-Google-Cloud-Project`. |
| `X-GCP-Access-Token` | Short-lived OAuth access token with Cloud Logging read scope. Aliases: `X-GCP-Logging-Access-Token`, `X-Google-Cloud-Access-Token`. |
| `X-GCP-Logging-Service-Account-Key-Base64` | Optional alternative to access tokens: base64-encoded service account JSON kept in local MCP client config. |
| `X-GCP-Logging-Service-Account-Key` | Optional raw service account JSON alternative. Prefer the base64 header for client config formatting. |
| `X-GCP-Logging-Location` | Default Cloud Logging bucket location. Defaults to `global`; use `-` only for listing buckets across all locations. |
| `X-GCP-Logging-Api-Base` | Optional Cloud Logging API base. Defaults to `https://logging.googleapis.com`. |
| `X-GCP-Logging-Scopes` | Optional OAuth scopes when minting a token from a service account key. Defaults to `https://www.googleapis.com/auth/logging.read`. |
| `X-GCP-Logging-Max-Results` | Google Cloud Logging result cap, capped at `1000`. |
| `X-GCP-Logging-Timeout-Ms` | Google Cloud Logging request timeout, capped at `60000`. |

## Environment Variables

Environment variables are still supported for local development, self-hosted single-tenant deployments, or server-owned integrations. For hosted multi-user SaaS, prefer the request headers above so user credentials remain request-scoped instead of stored in this server's env.

### Web App Analytics

The Vite web app can send product analytics to PostHog through `posthog-js` and `@posthog/react`. This is separate from the MCP server's read-only PostHog integration below.

| Variable | Description |
| --- | --- |
| `VITE_PUBLIC_POSTHOG_TOKEN` | Public PostHog project token from project settings. This is safe for browser use; do not use a personal API key here. |
| `VITE_PUBLIC_POSTHOG_HOST` | PostHog ingestion host. Use `https://us.i.posthog.com` for US Cloud or `https://eu.i.posthog.com` for EU Cloud. |

When these variables are unset, browser analytics are disabled and the app still runs normally.

The browser integration tracks sanitized pageviews, Clerk user identity, workspace group membership, onboarding provider selections, MCP token issuance, and copy/reveal actions. It disables PostHog autocapture, pageleave capture, rageclick capture, and session recording by default so generated MCP configs, provider headers, MCP tokens, and customer-owned integration secrets are not captured accidentally.

Convex-to-PostHog logs are configured separately in the Convex dashboard through Deployment Settings -> Integrations -> Log Streams. Convex Log Streams require a Convex Pro deployment and can send deployment logs to PostHog without adding a Convex-side package to this repo.

### Web App Auth

The web app uses Clerk hosted auth with Convex JWT validation. Activate Clerk's Convex integration, then use the Clerk Frontend API URL as the Convex issuer domain.

| Variable | Description |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for the Vite web app. Set this in the web app hosting environment. |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk Frontend API URL from the Convex integration setup. Set this in Convex environment variables before running `convex deploy`. `CLERK_FRONTEND_API_URL` is also accepted as an alias. |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Clerk webhook signing secret for `POST /clerk-webhook` on the Convex `.site` domain. `CLERK_WEBHOOK_SECRET` is also accepted as an alias. |

Configure Clerk webhooks to send `user.created`, `user.updated`, and `user.deleted` to `https://<deployment>.convex.site/clerk-webhook`. The webhook keeps Clerk profile fields in Convex in sync, while the app still creates the local workspace on first authenticated sign-in.

### MCP Server Analytics

The MCP server can also send sanitized usage analytics to PostHog through `posthog-node`. This is the primary product signal for actual MCP retention and activation because it records server-side `/mcp` requests and tool executions.

| Variable | Description |
| --- | --- |
| `MCP_ANALYTICS_POSTHOG_TOKEN` | Public PostHog project token used for MCP usage capture. Do not use `POSTHOG_PERSONAL_API_KEY`. |
| `MCP_ANALYTICS_POSTHOG_HOST` | PostHog ingestion host. Defaults to `https://us.i.posthog.com`; use `https://eu.i.posthog.com` for EU Cloud. |
| `MCP_ANALYTICS_POSTHOG_FLUSH_AT` | Number of queued events before flushing. Defaults to `20`. |
| `MCP_ANALYTICS_POSTHOG_FLUSH_INTERVAL_MS` | Background flush interval. Defaults to `10000`. |
| `MCP_ANALYTICS_POSTHOG_TIMEOUT_MS` | PostHog request timeout. Defaults to `10000`. |

When `MCP_ANALYTICS_POSTHOG_TOKEN` is unset, MCP usage analytics are disabled.

MCP analytics uses the tenant `workspaceId` as the PostHog distinct ID and attaches events to the `workspace` group. It captures request status/latency, enabled integration names, inferred MCP client family, tool name, integration, duration, and success. It does not capture authorization headers, MCP token values, provider credential headers, tool arguments, query text, query results, or raw user-agent strings.

### Dodo Payments Billing

Billing state is stored in Convex. Free workspaces get 50 MCP requests across their workspace tokens, then `/mcp` returns a 402 message asking them to upgrade. A Dodo subscription with `billingPlan=premium` and `billingStatus=active` gives unlimited access.

Set these in Convex environment variables for deployed billing functions:

| Variable | Description |
| --- | --- |
| `DODO_PAYMENTS_API_KEY` | Dodo Payments API key from Developer -> API. |
| `DODO_PAYMENTS_ENVIRONMENT` | `test_mode` or `live_mode`. Defaults to `test_mode`. |
| `DODO_PREMIUM_PRODUCT_ID` | Dodo subscription product ID for the `$14.99/month` unlimited plan. |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | Dodo webhook signing secret for `/dodo-webhook`. `DODO_WEBHOOK_SECRET` is also supported as an alias. |
| `APP_URL` | Public web app URL used for checkout return/cancel URLs. |
| `DODO_CHECKOUT_RETURN_URL` | Optional explicit checkout success return URL. |
| `DODO_CHECKOUT_CANCEL_URL` | Optional explicit checkout cancel URL. |

Configure the Dodo dashboard product as a monthly subscription priced at `$14.99` with no Dodo time-based trial. The trial is enforced by the app through the 50-request Convex usage limit.

Point Dodo webhooks at your Convex HTTP endpoint: `https://<deployment>.convex.site/dodo-webhook`. Enable subscription events such as `subscription.active`, `subscription.renewed`, `subscription.updated`, `subscription.plan_changed`, `subscription.on_hold`, `subscription.cancelled`, `subscription.expired`, and `subscription.failed`.

### Resend Welcome Email

New users receive a Comie-branded welcome email after their first Clerk sign-in. The send is triggered from the app after `users.upsertCurrent` and de-duped in Convex with `welcomeEmailSentAt`, so repeated sign-ins do not resend it.

When Dodo sends a subscription webhook that marks a workspace `active`, Comie also sends a Premium activation email. This is de-duped with `subscriptionActiveEmailSentAt`, so duplicate or renewal webhooks do not spam the workspace owner. Dodo can still send its own payment receipt separately.

Set these in Convex environment variables:

| Variable | Description |
| --- | --- |
| `RESEND_API_KEY` | Resend API key with permission to send from your verified domain. |
| `RESEND_FROM_EMAIL` | Verified sender, for example `Comie <hello@comie.dev>`. |
| `RESEND_REPLY_TO_EMAIL` | Optional reply-to inbox. |

In Resend, verify the `comie.dev` sending domain and add the required DNS records before using `hello@comie.dev` or any other branded sender.

### Server

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port. Defaults to `8080`. |
| `MCP_TOKEN` | Bearer token required for `ALL /mcp`. |
| `WORKSPACE_ID` | v1 audit-log placeholder. Defaults to `v1-env`. |
| `MCP_UPGRADE_URL` | Optional URL returned in the MCP 402 response after free usage is exhausted. Defaults to `APP_URL` or `https://app.comie.dev/app`. |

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

### Redis

Use either a URL or individual fields. `REDIS_URL` wins over individual fields.

| Variable | Description |
| --- | --- |
| `REDIS_URL` | Direct Redis URL, for example `redis://readonly_user:password@host:6379/0` or `rediss://...`. |
| `REDIS_HOST` | Redis host. |
| `REDIS_PORT` | Redis port. Defaults to `6379`. |
| `REDIS_USERNAME` | Redis ACL username. |
| `REDIS_PASSWORD` | Redis password. |
| `REDIS_DATABASE` | Redis database number. |
| `REDIS_TLS` | Set to `true` to use TLS with individual-field config. |
| `REDIS_CONNECT_TIMEOUT_MS` | Redis connection timeout. Defaults to `10000`, capped at `60000`. |

### MongoDB

Use a direct URI and database name. `MONGODB_URI` should use a read-only database user.

| Variable | Description |
| --- | --- |
| `MONGODB_URI` | Direct MongoDB URI, for example `mongodb+srv://readonly_user:password@cluster.mongodb.net/app?retryWrites=false`. |
| `MONGODB_DATABASE` | MongoDB database name. |
| `MONGODB_MAX_DOCUMENTS` | Default maximum documents returned by find/aggregate/schema sampling. Defaults to `100`, capped at `1000`. |
| `MONGODB_QUERY_TIMEOUT_MS` | Per-operation timeout. Defaults to `30000`, capped at `60000`. |
| `MONGODB_CONNECT_TIMEOUT_MS` | Connection/server-selection timeout. Defaults to `10000`, capped at `60000`. |
| `MONGODB_MAX_POOL_SIZE` | MongoDB pool size. Defaults to `10`, capped at `100`. |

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

### PostHog

PostHog uses the private REST API with a personal API key. The official `posthog-node` SDK is not used for this integration because it is designed for event capture and feature flag evaluation, not broad read-only project data access.

| Variable | Description |
| --- | --- |
| `POSTHOG_HOST` | PostHog private API host. Use `https://us.posthog.com` for US Cloud or `https://eu.posthog.com` for EU Cloud. |
| `POSTHOG_PROJECT_ID` | Numeric PostHog project ID from `Project settings` -> `Variables`. |
| `POSTHOG_PERSONAL_API_KEY` | Personal API key from `User settings` -> `Personal API keys`. Use least-privilege read scopes such as Query Read. |
| `POSTHOG_API_KEY` | Optional alias for `POSTHOG_PERSONAL_API_KEY`. |
| `POSTHOG_QUERY_MAX_LIMIT` | Default max rows for `posthog_hogql_query`. Defaults to `1000`, capped at `50000`. |
| `POSTHOG_TIMEOUT_MS` | Request timeout for PostHog API calls. Defaults to `QUERY_TIMEOUT_MS`, capped at `60000`. |

Get the PostHog values:

1. Set `POSTHOG_HOST` to your private API host: `https://us.posthog.com` for US Cloud, `https://eu.posthog.com` for EU Cloud, or your self-hosted app URL.
2. Get `POSTHOG_PROJECT_ID` from `Project settings` -> `Variables` -> `Project ID`. The US Cloud shortcut is `https://us.posthog.com/settings/project#variables`.
3. Get `POSTHOG_PERSONAL_API_KEY` from `User settings` -> `Personal API keys`. The US Cloud shortcut is `https://us.posthog.com/settings/user-api-keys?preset=mcp_server`.
4. Create the key with the read scopes needed for your tools, such as `Query Read`, `Project Read`, and any product-specific read scopes you plan to use.
5. Copy the key immediately; PostHog only shows the value once.

Do not use the public project token or `api_token` for `POSTHOG_PERSONAL_API_KEY`; private read endpoints require a personal API key, usually starting with `phx_`.

### Sentry

Sentry uses the REST API directly. This server does not proxy `https://mcp.sentry.dev/mcp` because the official hosted MCP includes OAuth flows and write-capable tools for project/team/issue management.

| Variable | Description |
| --- | --- |
| `SENTRY_API_BASE` | Sentry API base. Defaults to `https://sentry.io`. For self-hosted Sentry, use your Sentry origin. |
| `SENTRY_HOST` | Optional alias for `SENTRY_API_BASE`; accepts a host like `sentry.io` or `sentry.example.com`. |
| `SENTRY_ACCESS_TOKEN` | Sentry user auth token. Use least-privilege read scopes such as `org:read`, `project:read`, `team:read`, and `event:read`. |
| `SENTRY_AUTH_TOKEN` | Optional alias for `SENTRY_ACCESS_TOKEN`. |
| `SENTRY_TOKEN` | Optional alias for `SENTRY_ACCESS_TOKEN`. |
| `SENTRY_ORGANIZATION_SLUG` | Optional default organization slug for organization-scoped tools. |
| `SENTRY_ORGANIZATION` | Optional alias for `SENTRY_ORGANIZATION_SLUG`. |
| `SENTRY_REGION_URL` | Optional Sentry SaaS regional URL, such as `https://us.sentry.io`. Usually discovered by `sentry_organizations`. |
| `SENTRY_MAX_RESULTS` | Default result cap. Defaults to `25`, capped at `100`. |
| `SENTRY_TIMEOUT_MS` | Request timeout. Defaults to `QUERY_TIMEOUT_MS`, capped at `60000`. |

### Railway

Railway uses the GraphQL Public API directly instead of proxying the official local Railway MCP package. The official package shells out to the Railway CLI and includes write-capable workflows; this integration is hosted, request-scoped, and read-only.

| Variable | Description |
| --- | --- |
| `RAILWAY_API_BASE` | Railway GraphQL endpoint. Defaults to `https://backboard.railway.com/graphql/v2`. |
| `RAILWAY_TOKEN` | Railway account, workspace, or OAuth token. Sent as `Authorization: Bearer`. |
| `RAILWAY_API_TOKEN` | Optional alias for `RAILWAY_TOKEN`. |
| `RAILWAY_PROJECT_TOKEN` | Railway project token. Sent as `Project-Access-Token`, as required by Railway. |
| `RAILWAY_WORKSPACE_ID` | Optional default workspace ID for workspace token reads. |
| `RAILWAY_PROJECT_ID` | Optional default project ID for project-scoped tools. Project tokens can auto-resolve this via `projectToken`. |
| `RAILWAY_ENVIRONMENT_ID` | Optional default environment ID. Project tokens can auto-resolve this via `projectToken`. |
| `RAILWAY_SERVICE_ID` | Optional default service ID for service-scoped tools. |
| `RAILWAY_MAX_RESULTS` | Default result cap. Defaults to `25`, capped at `100`. |
| `RAILWAY_LOG_LIMIT` | Default log line cap. Defaults to `100`, capped at `1000`. |
| `RAILWAY_TIMEOUT_MS` | Request timeout. Defaults to `QUERY_TIMEOUT_MS`, capped at `60000`. |

### Google Cloud Logging

Google Cloud Logging uses the Cloud Logging REST API directly instead of proxying Google's remote MCP endpoint. This keeps credentials request-scoped and keeps the hosted integration read-only.

| Variable | Description |
| --- | --- |
| `GCP_LOGGING_API_BASE` | Cloud Logging API base. Defaults to `https://logging.googleapis.com`. |
| `GCP_LOGGING_PROJECT_ID` | Default Google Cloud project ID for Logging reads. |
| `GOOGLE_CLOUD_PROJECT` | Optional alias for project ID. `GCP_PROJECT` and `GCLOUD_PROJECT` are also supported. |
| `GCP_LOGGING_LOCATION` | Default bucket/view location. Defaults to `global`; use `-` only for bucket listing across all locations. |
| `GCP_LOGGING_ACCESS_TOKEN` | Short-lived OAuth access token with Cloud Logging read scope. |
| `GOOGLE_CLOUD_ACCESS_TOKEN` | Optional alias for `GCP_LOGGING_ACCESS_TOKEN`. |
| `GCP_LOGGING_SERVICE_ACCOUNT_KEY` | Optional raw service account JSON. Prefer request headers or base64 for hosted usage. |
| `GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY` | Optional alias for `GCP_LOGGING_SERVICE_ACCOUNT_KEY`. |
| `GCP_LOGGING_SERVICE_ACCOUNT_KEY_BASE64` | Optional base64-encoded service account JSON. |
| `GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY_BASE64` | Optional alias for `GCP_LOGGING_SERVICE_ACCOUNT_KEY_BASE64`. |
| `GCP_LOGGING_SCOPES` | OAuth scopes used when minting a token from a service account key. Defaults to `https://www.googleapis.com/auth/logging.read`. |
| `GCP_LOGGING_MAX_RESULTS` | Default result cap. Defaults to `50`, capped at `1000`. |
| `GCP_LOGGING_TIMEOUT_MS` | Request timeout. Defaults to `QUERY_TIMEOUT_MS`, capped at `60000`. |

Grant the identity least-privilege IAM such as `roles/logging.viewer`. Add `roles/logging.privateLogViewer` only when private logs or Data Access audit logs are required.

## Sentry Safety Model

The Sentry integration is read-only. Sentry account-data tools use GET-only REST API calls. `sentry_docs_search` uses Sentry's official read-only documentation search endpoint, which is a POST because that endpoint accepts a JSON search body.

- Exposed tools cover read-side debugging workflows: organizations, projects, teams, releases, issues, issue events, event search, tags, project DSNs, traces, replays, profiles, event attachments, and Sentry documentation.
- Write tools from the official Sentry MCP, such as creating projects/teams/DSNs or updating issues/projects, are not exposed.
- `analyze_issue_with_seer` from the official Sentry MCP is not exposed because it can start a new Seer/autofix analysis. `sentry_issue_autofix_state` only reads existing state.
- `use_sentry` from the official Sentry MCP is not exposed because it is an embedded-agent wrapper that can route to write-capable tools depending on granted skills.
- Sentry event search uses Sentry search syntax and API fields, not SQL.
- Results are capped with `SENTRY_MAX_RESULTS` or request header overrides, up to `100`.
- Attachment downloads are capped by the tool `maxBytes` argument, up to `5000000` bytes.
- Sentry SaaS region URLs can be discovered with `sentry_organizations` and passed as `regionUrl` or `X-Sentry-Region-Url`.
- Tool outputs pass through common secret redaction.

## Railway Safety Model

The Railway integration is read-only and uses documented GraphQL Public API queries. It does not run the Railway CLI and does not expose the official Railway MCP package's write-capable workflows.

- Exposed tools cover read-side operations: token scope, workspace, projects, project members, services, service instances, resource limits, environments, deployments, build/runtime/environment/HTTP logs, variables, domains, TCP proxies, volumes, backups, backup schedules, and regions.
- Mutations from the official API docs, such as project/service/environment creation, variable upserts, deployments, redeploys, restarts, rollbacks, domain creation, and volume/backup writes, are not exposed.
- Account, workspace, and OAuth tokens are sent to Railway as `Authorization: Bearer`.
- Project tokens are sent as `Project-Access-Token`, matching Railway's documented requirement.
- `railway_variables` and `railway_variables_for_deployment` redact all variable values before returning them.
- Log outputs pass through common secret redaction for token, credential, password, API key, authorization, cookie, JWT, and credential URL patterns.

## Google Cloud Logging Safety Model

The Google Cloud Logging integration is read-only and uses Cloud Logging REST API reads directly. It does not proxy Google's remote MCP endpoint, which includes a broader hosted authentication flow outside this server's request-scoped credential model.

- Exposed tools cover read-side operations: auth info, log entry searches, log names, buckets, views, logs-based metrics, and monitored resource descriptors.
- Write operations such as sink changes, bucket/view/metric mutations, exclusion updates, IAM changes, and log deletion are not exposed.
- Credentials can be passed as a short-lived OAuth token or as a local service account key used only to mint an OAuth token with the configured read scopes.
- Results are capped with `GCP_LOGGING_MAX_RESULTS` or request header overrides, up to `1000`.
- Use `roles/logging.viewer` for normal log reads, and add `roles/logging.privateLogViewer` only when private logs are required.
- Tool outputs pass through common secret redaction for Google OAuth tokens, API keys, private keys, bearer tokens, JWTs, and credential URL patterns.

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
- The allowed start keywords and forbidden keyword lists live in exported policy sets for easier Postgres/MySQL maintenance.
- SQL comments are stripped before validation.
- Quoted strings are stripped before forbidden keyword checks, so `SELECT 'DELETE' AS word` is allowed.
- A `LIMIT` is added automatically when missing.
- Postgres runs queries inside `BEGIN READ ONLY`.
- MySQL runs queries inside a read-only transaction.

Validation is one layer. Use read-only DB users, read replicas, database permissions, query timeouts, and network allowlists.

## Redis Safety Model

Redis read access is based on an explicit command allowlist in `src/security/redis-policy.ts`.

- Exposed Redis tools call fixed read-only commands such as `GET`, `MGET`, `SCAN`, `HGETALL`, `LRANGE`, `SMEMBERS`, `ZRANGE`, and `INFO`.
- Write and operational commands such as `SET`, `DEL`, `EXPIRE`, `FLUSHDB`, `CONFIG`, `EVAL`, `SCRIPT`, and `SHUTDOWN` are rejected.
- Unknown Redis commands are rejected by default.
- `redis_keys` is available for discovery but returns a warning because `KEYS` can block Redis; prefer `redis_scan` in production.
- Tool outputs pass through common secret redaction.

Use Redis ACL users restricted to read-only commands, network allowlists, and separate read replicas or non-production caches where possible.

## MongoDB Safety Model

MongoDB tools are read-only by design.

- Exposed tools are typed reads only: find, aggregate, count, list, indexes, schema sampling, stats, and explain.
- Writes, generic commands, shell/eval execution, collection creation, drops, and index mutation are not exposed.
- Filters reject `$where`.
- Aggregations reject `$out`, `$merge`, `$function`, `$accumulator`, and `$where`.
- Results are capped with `MONGODB_MAX_DOCUMENTS` or request header overrides, up to `1000`.
- Operations use `maxTimeMS` where supported and request `secondaryPreferred` reads from the driver.
- Tool outputs pass through common secret redaction.

Validation is one layer. Use read-only MongoDB users, Atlas/network allowlists, read replicas or secondaries where appropriate, and least-privilege database roles.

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

## PostHog Safety Model

PostHog read access is based on the personal API key scopes you provide.

- `posthog_hogql_query` only allows HogQL that starts with `SELECT`, `WITH`, or `EXPLAIN`.
- `posthog_query` runs PostHog Query API objects and recursively applies the HogQL read-only policy to embedded `HogQLQuery` blocks.
- Write and DDL keywords are rejected before queries are sent to PostHog.
- `OFFSET` is rejected because PostHog does not support it for programmatic Query API pagination.
- A `LIMIT` is added automatically when missing.
- `posthog_resource_get` is restricted to an explicit allowlist of common project resource collections.
- `posthog_api_get` is GET-only and restricted to the configured project path.
- Tool outputs pass through common secret redaction.

PostHog's `/query` endpoint is intended for ad-hoc analytics and embedded use cases, not bulk exports. Use PostHog batch exports for large or recurring ETL workloads.

## Architecture

```txt
apps/
  mcp-server/
    src/
      index.ts
      server/
      integrations/
      security/
      tenants/
    tests/
    docs/
packages/
convex/
```

`apps/mcp-server` is the existing hosted MCP service. `packages/` and `convex/` are reserved for the SaaS web app rollout: shared integration metadata and Convex-backed users, orgs, onboarding, and MCP token resolution.

Adding a new integration should only require:

1. Create a folder under `apps/mcp-server/src/integrations/<name>/`.
2. Implement the `Integration` interface.
3. Add it to `apps/mcp-server/src/integrations/registry.ts`.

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
- Use Redis ACLs with read-only command permissions whenever possible.
- Use read-only MongoDB users and Atlas/network allowlists whenever possible.
- Treat `CONVEX_ADMIN_KEY` and `CONVEX_DEPLOY_KEY` as high-privilege secrets.
- Treat `POSTHOG_PERSONAL_API_KEY` as a high-privilege secret and scope it to the minimum read permissions needed.
- Treat `SENTRY_ACCESS_TOKEN` as a high-privilege secret and scope it to the minimum read permissions needed.
- Treat Railway tokens as high-privilege secrets and prefer workspace or project tokens over broad account tokens when possible.
- Treat Google Cloud access tokens and service account keys as high-privilege secrets, and scope service accounts to the minimum Logging read roles needed.
- For hosted SaaS, prefer request headers for user-owned integration credentials. If credentials are ever persisted, store them in an encrypted per-workspace vault, not process env vars.
- Do not log secrets, query results, Convex tokens, or raw tool output by default.
- Add per-workspace rate limits before public SaaS launch.
- For SaaS, keep customer-owned integration credentials local to the user's MCP client and pass them through request headers.
