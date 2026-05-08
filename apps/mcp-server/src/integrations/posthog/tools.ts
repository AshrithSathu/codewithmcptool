import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { capQueryLimit } from "../../security/limits.js";
import { validateReadOnlyHogql } from "../../security/hogql-policy.js";
import { prepareReadOnlyPosthogQuery } from "../../security/posthog-query-policy.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import { createPosthogAdapter, type PosthogAdapter, type PosthogRefreshMode } from "./adapter.js";
import { loadPosthogConfigFromHeaders, type PosthogConfig } from "./config.js";

const queryParamSchema = z.record(z.union([z.string(), z.number(), z.boolean()]));
const projectResourcePaths = {
  actions: "actions/",
  annotations: "annotations/",
  cohorts: "cohorts/",
  dashboards: "dashboards/",
  event_definitions: "event_definitions/",
  experiments: "experiments/",
  feature_flags: "feature_flags/",
  hog_functions: "hog_functions/",
  insights: "insights/",
  notebooks: "notebooks/",
  persons: "persons/",
  property_definitions: "property_definitions/",
  session_recordings: "session_recordings/",
  subscriptions: "subscriptions/",
  surveys: "surveys/",
} as const;
const projectResourceSchema = z.enum([
  "actions",
  "annotations",
  "cohorts",
  "dashboards",
  "event_definitions",
  "experiments",
  "feature_flags",
  "hog_functions",
  "insights",
  "notebooks",
  "persons",
  "property_definitions",
  "session_recordings",
  "subscriptions",
  "surveys",
]);
const refreshSchema = z.enum([
  "blocking",
  "async",
  "force_blocking",
  "force_async",
  "force_cache",
  "lazy_async",
  "async_except_on_cache_miss",
]);

export function registerPosthogTools(
  server: McpServer,
  defaultConfig: PosthogConfig,
) {
  registerPosthogHogqlQueryTool(server, defaultConfig);
  registerPosthogQueryTool(server, defaultConfig);
  registerPosthogQueryStatusTool(server);
  registerPosthogProjectInfoTool(server);
  registerPosthogSchemaTool(server);
  registerPosthogResourceGetTool(server);
  registerPosthogApiGetTool(server);
}

function registerPosthogHogqlQueryTool(
  server: McpServer,
  defaultConfig: PosthogConfig,
) {
  registerAuditedPosthogTool(
    server,
    "posthog_hogql_query",
    "[PostHog] Execute a read-only HogQL query through the PostHog Query API. Only SELECT/WITH/EXPLAIN allowed.",
    {
      query: z.string().min(1).describe("The HogQL query to execute."),
      limit: z
        .number()
        .int()
        .positive()
        .max(50_000)
        .optional()
        .describe(`Optional row limit. Defaults to ${defaultConfig.queryMaxLimit}.`),
      name: z.string().optional().describe("Optional query name shown in PostHog query_log."),
      refresh: refreshSchema.optional().describe("PostHog query execution/cache mode. Defaults to blocking."),
    },
    async (args: {
      query: string;
      limit?: number;
      name?: string;
      refresh?: PosthogRefreshMode;
    }, { adapter, config }) => {
      const validation = validateReadOnlyHogql(args.query);

      if (!validation.isValid) {
        return { ok: false, engine: adapter.engine, error: validation.error };
      }

      const limit = capQueryLimit(args.limit, config.queryMaxLimit);
      const result = await adapter.executeHogql({
        query: args.query,
        limit,
        name: args.name,
        refresh: args.refresh,
      });

      return {
        ok: true,
        engine: adapter.engine,
        projectId: config.projectId,
        limit,
        result: redactSecrets(result),
      };
    },
  );
}

function registerPosthogQueryTool(
  server: McpServer,
  defaultConfig: PosthogConfig,
) {
  registerAuditedPosthogTool(
    server,
    "posthog_query",
    "[PostHog] Run a read-only PostHog Query API query object, such as TrendsQuery, FunnelsQuery, RetentionQuery, PathsQuery, EventsQuery, or HogQLQuery.",
    {
      query: z.record(z.unknown()).describe("PostHog Query API query object with a kind field."),
      limit: z
        .number()
        .int()
        .positive()
        .max(50_000)
        .optional()
        .describe(`Limit applied to embedded HogQLQuery strings. Defaults to ${defaultConfig.queryMaxLimit}.`),
      name: z.string().optional().describe("Optional query name shown in PostHog query_log."),
      refresh: refreshSchema.optional().describe("PostHog query execution/cache mode."),
      clientQueryId: z.string().optional().describe("Optional client query ID for tracking."),
      filtersOverride: z.record(z.unknown()).optional().describe("Optional dashboard filter overrides."),
      variablesOverride: z.record(z.unknown()).optional().describe("Optional variable overrides."),
    },
    async (args: {
      query: Record<string, unknown>;
      limit?: number;
      name?: string;
      refresh?: PosthogRefreshMode;
      clientQueryId?: string;
      filtersOverride?: Record<string, unknown>;
      variablesOverride?: Record<string, unknown>;
    }, { adapter, config }) => {
      const limit = capQueryLimit(args.limit, config.queryMaxLimit);
      const preparedQuery = prepareReadOnlyPosthogQuery(args.query, limit);

      if (!preparedQuery.isValid) {
        return { ok: false, engine: adapter.engine, error: preparedQuery.error };
      }

      const result = await adapter.executeQuery({
        query: preparedQuery.query,
        name: args.name,
        refresh: args.refresh,
        clientQueryId: args.clientQueryId,
        filtersOverride: args.filtersOverride,
        variablesOverride: args.variablesOverride,
      });

      return {
        ok: true,
        engine: adapter.engine,
        projectId: config.projectId,
        limit,
        result: redactSecrets(result),
      };
    },
  );
}

function registerPosthogQueryStatusTool(server: McpServer) {
  registerAuditedPosthogTool(
    server,
    "posthog_query_status",
    "[PostHog] Read the status/result for an async PostHog query by query ID.",
    {
      queryId: z.string().min(1).describe("PostHog query_status ID returned by an async query."),
    },
    async (args: { queryId: string }, { adapter }) => ({
      ok: true,
      engine: adapter.engine,
      result: redactSecrets(await adapter.getQueryStatus(args.queryId)),
    }),
  );
}

function registerPosthogProjectInfoTool(server: McpServer) {
  registerAuditedPosthogTool(
    server,
    "posthog_project_info",
    "[PostHog] Get configured PostHog project metadata.",
    {},
    async (_args: Record<string, never>, { adapter }) => ({
      ok: true,
      engine: adapter.engine,
      project: redactSecrets(await adapter.getProjectInfo()),
    }),
  );
}

function registerPosthogSchemaTool(server: McpServer) {
  registerAuditedPosthogTool(
    server,
    "posthog_schema",
    "[PostHog] Read event and property definitions for the configured project.",
    {
      limit: z.number().int().positive().max(1_000).optional().describe("Definitions per page."),
    },
    async (args: { limit?: number }, { adapter }) => ({
      ok: true,
      engine: adapter.engine,
      schema: redactSecrets(await adapter.getSchema(Math.min(args.limit ?? 100, 1_000))),
    }),
  );
}

function registerPosthogResourceGetTool(server: McpServer) {
  registerAuditedPosthogTool(
    server,
    "posthog_resource_get",
    "[PostHog] List or retrieve a common project-scoped PostHog resource such as dashboards, insights, feature flags, cohorts, persons, experiments, surveys, or session recordings.",
    {
      resource: projectResourceSchema.describe("Project resource type to read."),
      id: z
        .union([z.string().min(1), z.number().int().positive()])
        .optional()
        .describe("Optional resource ID. Omit to list the resource collection."),
      queryParams: queryParamSchema.optional().describe("Optional query string parameters."),
    },
    async (args: {
      resource: keyof typeof projectResourcePaths;
      id?: string | number;
      queryParams?: Record<string, string | number | boolean>;
    }, { adapter }) => {
      const path = buildProjectResourcePath(args.resource, args.id);

      return {
        ok: true,
        engine: adapter.engine,
        resource: args.resource,
        id: args.id,
        result: redactSecrets(await adapter.getProjectApi(path, args.queryParams)),
      };
    },
  );
}

function registerPosthogApiGetTool(server: McpServer) {
  registerAuditedPosthogTool(
    server,
    "posthog_api_get",
    "[PostHog] GET a project-scoped private PostHog API endpoint. Examples: dashboards/, insights/, feature_flags/, persons/, event_definitions/.",
    {
      path: z
        .string()
        .min(1)
        .describe("Project-scoped path or a full next URL from PostHog pagination."),
      queryParams: queryParamSchema.optional().describe("Optional query string parameters."),
    },
    async (args: { path: string; queryParams?: Record<string, string | number | boolean> }, { adapter }) => ({
      ok: true,
      engine: adapter.engine,
      result: redactSecrets(await adapter.getProjectApi(args.path, args.queryParams)),
    }),
  );
}

function buildProjectResourcePath(resource: keyof typeof projectResourcePaths, id?: string | number) {
  const basePath = projectResourcePaths[resource];

  if (id === undefined) {
    return basePath;
  }

  return `${basePath}${encodeURIComponent(String(id))}/`;
}

function registerAuditedPosthogTool<TArgs extends Record<string, unknown>>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, context: { adapter: PosthogAdapter; config: PosthogConfig }) => Promise<unknown>,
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
        const config = loadPosthogConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra));
        const adapter = createPosthogAdapter(config);
        const result = await handler(args as TArgs, { adapter, config });
        success = Boolean(
          result && typeof result === "object" && "ok" in result && result.ok === true,
        );
        return jsonContent(result);
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: "posthog",
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        auditToolCall({
          toolName,
          engine: "posthog",
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}
