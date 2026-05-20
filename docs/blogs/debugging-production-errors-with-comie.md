---
title: "How to Debug Production Errors with Comie: Logs, Database State, Redis Cache, and User Behavior"
description: "A practical production debugging workflow using Comie MCP tools across Sentry, Railway, Google Cloud Logging, Postgres, Redis, and PostHog."
product: "Comie.dev"
audience: "developers and engineering teams debugging live incidents"
---

# How to Debug Production Errors with Comie: Logs, Database State, Redis Cache, and User Behavior

Production bugs rarely live in one place.

A user reports that checkout failed. Sentry has the exception. Railway has the runtime logs. Postgres has the order row. Redis has the session or idempotency key. PostHog has the user journey. Google Cloud Logging may have service logs from another part of the system.

The hard part is not opening those tools. The hard part is connecting the evidence quickly enough to understand what happened.

Comie is built for that workflow. It gives your AI development tool safe, read-only access to the systems that explain production behavior. Instead of manually copying logs, database rows, Redis values, and analytics screenshots into a chat, you can ask your assistant to investigate through Comie's MCP tools.

This guide shows a practical debugging workflow.

## The production debugging question

Imagine this incident:

> Checkout errors increased after the latest deployment. Some users see a timeout. We need to know whether the cause is the deploy, the database, Redis cache state, or an external payment dependency.

A strong debugging workflow should answer:

1. What error is happening?
2. When did it start?
3. Which release or deployment introduced it?
4. Which users, routes, or environments are affected?
5. What do runtime logs say?
6. What does the database say?
7. What does Redis say?
8. What does user behavior show?
9. What is the most likely root cause?
10. What code or operational fix should we make?

Comie gives the assistant tools for each step.

## Step 1: Start from the error source

For exception-driven incidents, start with Sentry.

Useful Comie tools:

- `sentry_issues` — search grouped issues.
- `sentry_issue_details` — get an issue plus latest event, external links, replay IDs, and existing autofix state without starting a new analysis.
- `sentry_issue_events` — list events for an issue.
- `sentry_issue_event` — fetch a specific event or the latest event.
- `sentry_issue_tag_values` — inspect tag distribution such as URL, release, environment, browser, or user.
- `sentry_trace` and `sentry_trace_meta` — inspect traces and span trees.
- `sentry_event_search` — search events, logs, spans, profiles, metrics, counts, and aggregations.

Example prompt:

```txt
Use Comie to search Sentry for unresolved checkout timeout errors in production from the last 24 hours. Find the top issue, get its latest event, release, tags, trace metadata, affected URL, and any related replay IDs. Do not use write tools.
```

The assistant can then call read-only Sentry tools to establish the first facts:

- error type,
- message,
- stack trace,
- affected release,
- affected route,
- environment,
- first seen / last seen timestamps,
- event frequency,
- trace ID,
- replay ID,
- related user or request metadata.

A good intermediate summary looks like this:

```txt
Evidence so far:
- Issue: CHECKOUT-TIMEOUT-42
- Error: PaymentIntentCreate timed out after 30s
- Environment: production
- Release: web@2026.05.20.3
- First seen: 8 minutes after deployment
- Most common URL tag: /checkout/confirm
- Top affected browser: Mobile Safari
- Trace ID: 4f9c...32 hex chars
```

At this point you know what failed. You do not yet know why.

## Step 2: Correlate with the deployment

If the error started after a release, check deployment metadata and logs.

Useful Railway tools:

- `railway_latest_deployment` — get the latest successful deployment for a service/environment.
- `railway_deployments` — list deployments for a service in an environment.
- `railway_deployment` — inspect one deployment.
- `railway_build_logs` — read build logs.
- `railway_deployment_logs` — read runtime logs for a deployment.
- `railway_environment_logs` — read logs across all services in an environment.
- `railway_http_logs` — read HTTP request logs.
- `railway_variables` — list variable names with values redacted.
- `railway_service_limits` — inspect resource limits.

Example prompt:

```txt
Now check Railway. Find the latest successful production deployment for the API service, compare its deploy time with the Sentry issue first-seen time, then read runtime and HTTP logs around the first failures. Look for checkout, payment, Redis, database, timeout, and 5xx patterns.
```

The assistant can look for evidence such as:

- a new deployment minutes before the error spike,
- build warnings,
- missing or renamed environment variable names,
- runtime logs containing timeout errors,
- HTTP 500/502/504 patterns,
- memory or CPU pressure,
- service restart loops,
- dependency connection failures.

Comie redacts secret-looking values in logs and Railway variables. Railway variable tools are designed to return names with values redacted, so the assistant can detect missing or changed variable names without exposing secret values.

Example evidence summary:

```txt
Deployment evidence:
- Latest API deployment: dep_abc123
- Completed at: 14:05 UTC
- Sentry issue first seen: 14:13 UTC
- Runtime logs show repeated "Redis connection timeout" before checkout failure
- HTTP logs show /checkout/confirm p95 increased from ~800ms to >30s
- Railway variables include REDIS_URL name, value redacted
```

Now you have a timeline. Next, inspect state.

## Step 3: Check database truth with read-only SQL

Production logs show symptoms. The database often shows the truth.

Useful SQL tools:

- `postgres_query` — execute read-only Postgres queries.
- `mysql_query` — execute read-only MySQL queries.

Comie only allows `SELECT`, `WITH`, and `EXPLAIN`. It rejects multiple statements and write keywords such as `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, and `CREATE`. It also applies row limits and query timeouts.

Example prompt:

```txt
Using read-only Postgres queries, inspect recent checkout orders for affected users. Check whether orders are created, stuck in pending state, duplicated by idempotency key, or missing payment provider IDs. Keep results limited.
```

Example queries the assistant might run through `postgres_query`:

```sql
SELECT id, user_id, status, payment_provider_id, idempotency_key, created_at, updated_at
FROM orders
WHERE created_at >= now() - interval '2 hours'
ORDER BY created_at DESC
LIMIT 50;
```

```sql
SELECT status, count(*) AS orders
FROM orders
WHERE created_at >= now() - interval '2 hours'
GROUP BY status
ORDER BY orders DESC;
```

```sql
SELECT idempotency_key, count(*) AS attempts
FROM orders
WHERE created_at >= now() - interval '2 hours'
GROUP BY idempotency_key
HAVING count(*) > 1
ORDER BY attempts DESC
LIMIT 20;
```

```sql
EXPLAIN
SELECT id
FROM orders
WHERE user_id = 'user_123'
ORDER BY created_at DESC
LIMIT 20;
```

Good database evidence may reveal:

- orders stuck in `pending`,
- missing provider IDs,
- duplicate idempotency keys,
- records created but never finalized,
- slow query plans,
- a migration mismatch,
- one tenant or user segment affected.

Example summary:

```txt
Database evidence:
- Pending orders increased 5x in the last 2 hours
- Failed orders have idempotency_key present but payment_provider_id null
- No duplicate idempotency keys detected
- Query plan uses orders_user_id_created_at_idx, so this query is not the bottleneck
```

Now you know how durable state changed. Next, check cache state.

## Step 4: Inspect Redis safely

Redis bugs are common in production incidents because cache state is invisible from code. A stale key, missing session, bad TTL, or overloaded Redis instance can create symptoms that look like application bugs.

Useful Redis tools:

- `redis_scan` — cursor-based key discovery; preferred in production.
- `redis_get` — read a string key.
- `redis_mget` — read multiple string keys.
- `redis_hgetall` — read hash fields.
- `redis_lrange` — inspect lists.
- `redis_smembers` — inspect sets.
- `redis_zrange` — inspect sorted sets.
- `redis_info` — inspect server info and sections such as memory, stats, clients, keyspace, commandstats.

Comie blocks write and operational Redis commands such as `SET`, `DEL`, `EXPIRE`, `FLUSHDB`, `CONFIG`, `EVAL`, and `SHUTDOWN`. It exposes a warning for `redis_keys` because `KEYS` can block production Redis; use `redis_scan` instead.

Example prompt:

```txt
Inspect Redis for checkout/session/idempotency keys related to user_123 and recent failed orders. Use redis_scan, not redis_keys. Check TTL-related patterns if available through values or key naming, and inspect Redis memory/stats via redis_info.
```

Example Redis investigation path:

```txt
1. redis_scan with pattern "checkout:*user_123*" and count 100
2. redis_scan with pattern "idempotency:*ord_*" and count 100
3. redis_get for matching string keys
4. redis_hgetall for matching hash keys
5. redis_info section "stats"
6. redis_info section "memory"
7. redis_info section "clients"
```

Evidence Redis might reveal:

- checkout lock key exists longer than expected,
- idempotency key points to an old pending order,
- session cart hash is missing a required field,
- Redis memory pressure or high rejected connections,
- a cache key format changed after deploy.

Example summary:

```txt
Redis evidence:
- checkout:lock:user_123 exists for affected users
- lock value references pending order ord_789
- Redis stats show increased rejected_connections during the incident window
- Key naming changed from checkout:session:<id> to checkout:v2:session:<id> in new code, but old cleanup path still scans old prefix
```

This is the kind of context a code-only assistant would miss.

## Step 5: Check logs outside Railway when needed

If your service emits logs to Google Cloud, Comie can inspect Cloud Logging as well.

Useful Google Cloud Logging tools:

- `gcp_logging_log_entries` — search log entries with Logging query language.
- `gcp_logging_log_names` — list log names.
- `gcp_logging_buckets` and `gcp_logging_bucket` — inspect log buckets.
- `gcp_logging_views` and `gcp_logging_view` — inspect views.
- `gcp_logging_log_metrics` — list logs-based metrics.
- `gcp_logging_monitored_resource_descriptors` — discover resource types.

Example prompt:

```txt
Search Google Cloud Logging for ERROR or higher checkout and payment logs in the last hour. Include entries for request_id=req_abc if present, and summarize repeated messages with timestamps.
```

Example filter shape:

```txt
severity >= ERROR
jsonPayload.request_id="req_abc"
timestamp >= "2026-05-20T14:00:00Z"
timestamp <= "2026-05-20T15:00:00Z"
```

The assistant can use this when production context spans multiple platforms.

## Step 6: Validate user impact with PostHog

After finding the technical failure, check product impact. Did the error affect one user, one browser, one cohort, or everyone?

Useful PostHog tools:

- `posthog_hogql_query` — run read-only HogQL.
- `posthog_query` — run read-only Query API objects such as trends, funnels, paths, retention, events, or HogQL.
- `posthog_query_status` — read async query status/results.
- `posthog_project_info` — read project metadata.
- `posthog_schema` — inspect event and property definitions.
- `posthog_resource_get` — read common resources such as dashboards, insights, feature flags, cohorts, persons, experiments, surveys, and session recordings.

Comie applies read-only HogQL policy to PostHog queries. It only allows `SELECT`, `WITH`, or `EXPLAIN`, rejects write/DDL keywords, and applies limits.

Example prompt:

```txt
Use PostHog to measure checkout impact since the deployment. Compare checkout_started to checkout_completed for the last 2 hours versus the previous 2 hours. Break down by browser and release if those properties exist.
```

Example HogQL:

```sql
SELECT
  event,
  count() AS events
FROM events
WHERE timestamp >= now() - interval 2 hour
  AND event IN ('checkout_started', 'checkout_completed', 'checkout_failed')
GROUP BY event
ORDER BY events DESC
LIMIT 100;
```

Example breakdown:

```sql
SELECT
  properties.$browser AS browser,
  event,
  count() AS events
FROM events
WHERE timestamp >= now() - interval 2 hour
  AND event IN ('checkout_started', 'checkout_completed', 'checkout_failed')
GROUP BY browser, event
ORDER BY events DESC
LIMIT 100;
```

PostHog can confirm whether the issue is a backend exception with low user impact or a conversion-breaking production incident.

Example summary:

```txt
User impact:
- checkout_started volume is normal
- checkout_completed dropped 38% after deployment
- checkout_failed increased mostly on Mobile Safari
- failure correlates with release web@2026.05.20.3
```

## Step 7: Ask the assistant for a root-cause report

Once the assistant has used Comie to inspect all relevant systems, ask for a structured report.

Example prompt:

```txt
Based on the Sentry issue, Railway logs, Postgres rows, Redis keys, and PostHog funnel data, write a production debugging report with:

1. timeline,
2. affected users/routes/releases,
3. evidence from each tool,
4. most likely root cause,
5. confidence level,
6. immediate mitigation,
7. code fix proposal,
8. follow-up monitoring queries.
```

A useful final report might say:

```txt
Most likely root cause:
The latest deployment changed checkout cache key prefixes but left the lock cleanup path using the old prefix. Failed payment attempts leave checkout:lock:<user> keys behind. Subsequent attempts wait until timeout, causing Sentry checkout timeout errors and a PostHog checkout completion drop.

Evidence:
- Sentry issue started 8 minutes after release web@2026.05.20.3
- Railway runtime logs show timeout waiting for checkout lock
- Postgres shows pending orders with null payment_provider_id
- Redis shows checkout lock keys for affected users
- PostHog shows checkout_completed down 38% after deployment

Mitigation:
Clear stale checkout lock keys for affected users using an approved operational process outside Comie, then deploy a code fix that uses one shared key builder for lock create/read/delete paths.
```

Comie does not perform the mutation. It gives the evidence. Your team still controls production changes through normal operational procedures.

## Example end-to-end Comie prompt

Here is a complete prompt you can use inside an AI client configured with Comie:

```txt
We have a production checkout incident.

Use Comie read-only tools only.

Investigate:
1. Sentry unresolved checkout errors from the last 24 hours.
2. Latest Railway deployment for the API service and runtime logs around the first error.
3. HTTP logs for /checkout/confirm failures.
4. Postgres order rows created during the incident, grouped by status.
5. Redis checkout/idempotency/session keys for affected users; use redis_scan, not redis_keys.
6. PostHog checkout funnel impact since the deployment.

Return:
- timeline,
- evidence by system,
- likely root cause,
- safest mitigation,
- code areas to inspect,
- follow-up monitoring checks.
```

This is where Comie becomes more than an integration list. It becomes a debugging workflow.

## Why Comie is safer than ad hoc AI debugging

The unsafe version of AI debugging is pasting production data into a chat and hoping nothing sensitive leaks. Comie provides a controlled alternative:

- One authenticated MCP endpoint.
- Workspace-scoped MCP tokens.
- Per-request integration credentials via headers.
- Integration allowlists with `X-MCP-Integrations`.
- SQL read-only validation.
- Redis command allowlists.
- MongoDB read-only query and aggregation policies.
- Read-only Sentry, Railway, PostHog, Convex, and Google Cloud Logging tools.
- Result caps, query timeouts, and pagination.
- Secret redaction in tool outputs.
- Audit logs for tool name, engine, duration, success, and workspace.
- Free usage limits and premium workspace access handled through the Comie app.

The goal is not to give an AI agent unrestricted production control. The goal is to give it enough read-only context to help developers reason faster.

## The bigger product use case

Comie is useful for more than major incidents. Teams can use it for everyday production-aware development:

- "Find the slowest Postgres query related to this endpoint."
- "Check whether this Redis key still exists after checkout completes."
- "Which release introduced this Sentry issue?"
- "Are Railway logs showing memory pressure?"
- "Did users stop completing onboarding after yesterday's deploy?"
- "Compare failed payment events in PostHog with failed order rows in Postgres."
- "Search GCP logs for request ID `req_123` and summarize the chain."

Every one of those questions usually requires jumping between tools. Comie brings those tools into the development environment through MCP.

## Final takeaway

Production debugging is a context problem. Logs explain symptoms. Databases explain state. Redis explains cache behavior. Analytics explains user impact. Error tracking explains stack traces and releases. Infrastructure explains deployment and runtime conditions.

Comie connects those pieces so your AI assistant can investigate with evidence.

That means faster debugging, less copy-paste, fewer guesses, and safer production-aware development.
