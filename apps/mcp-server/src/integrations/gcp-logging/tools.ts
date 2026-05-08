import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import {
  createGcpLoggingAdapter,
  type GcpLoggingAdapter,
  type GcpLoggingBucketInput,
  type GcpLoggingListBucketsInput,
  type GcpLoggingListEntriesInput,
  type GcpLoggingListLogNamesInput,
  type GcpLoggingListMetricsInput,
  type GcpLoggingListResourceDescriptorsInput,
  type GcpLoggingListViewsInput,
  type GcpLoggingViewInput,
} from "./adapter.js";
import { loadGcpLoggingConfigFromHeaders, type GcpLoggingConfig } from "./config.js";

const pageSizeSchema = z.number().int().positive().max(1_000).optional().describe("Maximum results. Capped by X-GCP-Logging-Max-Results.");
const pageTokenSchema = z.string().min(1).optional().describe("Continuation token from a previous Google Cloud Logging response.");
const projectIdSchema = z.string().min(1).optional().describe("GCP project ID. Defaults to X-GCP-Project-Id or X-GCP-Logging-Project-Id.");
const parentSchema = z.string().min(1).optional().describe("Full Logging parent resource, such as projects/my-project, organizations/123, folders/456, or billingAccounts/789.");
const locationSchema = z.string().min(1).optional().describe("Logging bucket location. Defaults to X-GCP-Logging-Location or global. Use '-' only for bucket listing across all locations.");
const bucketIdSchema = z.string().min(1).optional().describe("Log bucket ID, such as _Default, _Required, or a custom bucket ID.");
const bucketNameSchema = z.string().min(1).optional().describe("Full log bucket resource name, such as projects/my-project/locations/global/buckets/_Default.");
const viewNameSchema = z.string().min(1).optional().describe("Full log view resource name, such as projects/my-project/locations/global/buckets/_Default/views/_AllLogs.");
const resourceNamesSchema = z.array(z.string().min(1)).min(1).max(100).optional().describe("Resources or LogViews to search, such as projects/my-project or projects/my-project/locations/global/buckets/_Default/views/_AllLogs. Defaults to the configured project.");
const logFilterSchema = z.string().trim().max(20_000).optional().describe("Google Cloud Logging query language filter. Add indexed fields and timestamp ranges for faster reads.");
const severitySchema = z.enum(["DEBUG", "INFO", "NOTICE", "WARNING", "ERROR", "CRITICAL", "ALERT", "EMERGENCY"]);
const pageSchema = {
  pageSize: pageSizeSchema,
  pageToken: pageTokenSchema,
};
const projectScopedSchema = {
  projectId: projectIdSchema,
};

export function registerGcpLoggingTools(server: McpServer, defaultConfig: GcpLoggingConfig) {
  registerGcpLoggingTool(
    server,
    "gcp_logging_auth_info",
    "[Google Cloud Logging] Show the configured project, location, auth mode, and API base without returning secrets.",
    {},
    async (_args: Record<string, never>, { adapter }) => ok("auth", await adapter.getAuthInfo()),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_log_entries",
    "[Google Cloud Logging] Search and retrieve log entries with Logging query language. Uses entries:list and defaults to timestamp desc.",
    {
      ...projectScopedSchema,
      resourceNames: resourceNamesSchema,
      filter: logFilterSchema,
      orderBy: z.enum(["timestamp asc", "timestamp desc"]).optional(),
      startTime: z.string().min(1).optional().describe("Optional RFC3339 lower timestamp bound added as timestamp >= startTime."),
      endTime: z.string().min(1).optional().describe("Optional RFC3339 upper timestamp bound added as timestamp <= endTime."),
      minSeverity: severitySchema.optional().describe("Optional minimum severity added as severity >= value."),
      ...pageSchema,
    },
    async (args: GcpLoggingListEntriesInput, { adapter }) => ok("entries", await adapter.listLogEntries(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_log_names",
    "[Google Cloud Logging] List log names that currently have entries in a project, folder, organization, or billing account.",
    {
      ...projectScopedSchema,
      parent: parentSchema,
      resourceNames: resourceNamesSchema,
      ...pageSchema,
    },
    async (args: GcpLoggingListLogNamesInput, { adapter }) => ok("logs", await adapter.listLogNames(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_buckets",
    "[Google Cloud Logging] List log buckets for a project, folder, organization, or billing account location. Location '-' returns all buckets.",
    {
      ...projectScopedSchema,
      parent: z.string().min(1).optional().describe("Full location parent, such as projects/my-project/locations/- or organizations/123/locations/global."),
      location: locationSchema,
      ...pageSchema,
    },
    async (args: GcpLoggingListBucketsInput, { adapter }) => ok("buckets", await adapter.listBuckets(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_bucket",
    "[Google Cloud Logging] Get one log bucket by full name, or by bucketId plus project/location.",
    {
      ...projectScopedSchema,
      name: bucketNameSchema,
      bucketId: bucketIdSchema,
      location: locationSchema,
    },
    async (args: GcpLoggingBucketInput, { adapter }) => ok("bucket", await adapter.getBucket(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_views",
    "[Google Cloud Logging] List log views in a bucket. Defaults to the configured project's _Default bucket.",
    {
      ...projectScopedSchema,
      parent: z.string().min(1).optional().describe("Full bucket parent, such as projects/my-project/locations/global/buckets/_Default."),
      bucketId: bucketIdSchema,
      location: locationSchema,
      ...pageSchema,
    },
    async (args: GcpLoggingListViewsInput, { adapter }) => ok("views", await adapter.listViews(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_view",
    "[Google Cloud Logging] Get one log view by full name, or by bucket/view IDs plus project/location.",
    {
      ...projectScopedSchema,
      name: viewNameSchema,
      bucketId: bucketIdSchema,
      viewId: z.string().min(1).optional().describe("Log view ID, such as _AllLogs or a custom view ID."),
      location: locationSchema,
    },
    async (args: GcpLoggingViewInput, { adapter }) => ok("view", await adapter.getView(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_log_metrics",
    "[Google Cloud Logging] List logs-based metrics for a project.",
    {
      ...projectScopedSchema,
      parent: z.string().min(1).optional().describe("Project parent, such as projects/my-project."),
      ...pageSchema,
    },
    async (args: GcpLoggingListMetricsInput, { adapter }) => ok("metrics", await adapter.listLogMetrics(args)),
  );

  registerGcpLoggingTool(
    server,
    "gcp_logging_monitored_resource_descriptors",
    "[Google Cloud Logging] List monitored resource descriptors to discover resource.type values for filters.",
    pageSchema,
    async (args: GcpLoggingListResourceDescriptorsInput, { adapter }) => ok("descriptors", await adapter.listMonitoredResourceDescriptors(args)),
  );

  void defaultConfig;
}

function ok(key: string, value: unknown) {
  return {
    ok: true,
    engine: "gcp-logging",
    [key]: redactSecrets(value),
  };
}

function registerGcpLoggingTool<TArgs extends object>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, context: { adapter: GcpLoggingAdapter; config: GcpLoggingConfig }) => Promise<unknown>,
) {
  server.registerTool(toolName, { description, inputSchema }, async (args, extra) => {
    const startedAt = Date.now();
    let success = false;
    let adapter: GcpLoggingAdapter | null = null;

    try {
      const config = loadGcpLoggingConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra));
      adapter = createGcpLoggingAdapter(config);
      const result = await handler(args as TArgs, { adapter, config });
      success = Boolean(result && typeof result === "object" && "ok" in result && result.ok === true);
      return jsonContent(redactSecrets(result));
    } catch (error) {
      return jsonContent({
        ok: false,
        engine: "gcp-logging",
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await adapter?.close().catch(() => undefined);
      auditToolCall({
        toolName,
        engine: "gcp-logging",
        durationMs: Date.now() - startedAt,
        success,
        workspaceId: getWorkspaceIdPlaceholder(),
      });
    }
  });
}
