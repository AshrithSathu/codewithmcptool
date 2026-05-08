import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import { createSentryAdapter, type SentryAdapter, type SentryEventDataset, type SentryIssueSort, type SentryReplaySort } from "./adapter.js";
import { loadSentryConfigFromHeaders, type SentryConfig } from "./config.js";

const limitSchema = z.number().int().positive().max(100).optional().describe("Maximum results. Capped by X-Sentry-Max-Results.");
const orgScopedSchema = {
  organizationSlug: z.string().min(1).optional().describe("Sentry organization slug. Defaults to X-Sentry-Organization or SENTRY_ORGANIZATION_SLUG."),
  regionUrl: z.string().min(1).optional().describe("Optional Sentry SaaS regional URL, such as https://us.sentry.io."),
};
const querySchema = z.string().trim().optional().describe("Optional Sentry search query syntax.");
const timeSchema = {
  statsPeriod: z.string().optional().describe("Relative time range, such as 1h, 24h, 7d, 14d, or 30d."),
  start: z.string().optional().describe("Absolute range start in ISO 8601 format. Must be paired with end."),
  end: z.string().optional().describe("Absolute range end in ISO 8601 format. Must be paired with start."),
};
const issueSortSchema = z.enum(["date", "freq", "new", "user"]);
const eventDatasetSchema = z.enum(["errors", "spans", "logs", "metrics", "profiles"]);
const replaySortSchema = z.enum(["-started_at", "started_at", "-count_errors", "-count_rage_clicks", "-count_dead_clicks", "-duration", "duration"]);
const maxBytesSchema = z.number().int().positive().max(5_000_000).optional().describe("Maximum attachment bytes to return. Defaults to 1000000, capped at 5000000.");

export function registerSentryTools(server: McpServer, defaultConfig: SentryConfig) {
  registerSentrySimpleTool(server, "sentry_whoami", "[Sentry] Get the authenticated Sentry user for the configured token.", {}, (_args: Record<string, never>, adapter) => adapter.getAuthenticatedUser());
  registerSentrySimpleTool(server, "sentry_organizations", "[Sentry] List organizations visible to the token. Uses Sentry SaaS region discovery when available.", { query: querySchema, limit: limitSchema }, (args: { query?: string; limit?: number }, adapter) => adapter.listOrganizations(args));
  registerSentrySimpleTool(server, "sentry_organization", "[Sentry] Get one organization by slug.", orgScopedSchema, (args: { organizationSlug?: string; regionUrl?: string }, adapter) => adapter.getOrganization(args));
  registerSentrySimpleTool(server, "sentry_projects", "[Sentry] List projects in an organization.", { ...orgScopedSchema, query: querySchema, limit: limitSchema }, (args: { organizationSlug?: string; regionUrl?: string; query?: string; limit?: number }, adapter) => adapter.listProjects(args));
  registerSentrySimpleTool(server, "sentry_project", "[Sentry] Get one project by slug or numeric ID.", { ...orgScopedSchema, projectSlugOrId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; projectSlugOrId: string }, adapter) => adapter.getProject(args));
  registerSentrySimpleTool(server, "sentry_teams", "[Sentry] List teams in an organization.", { ...orgScopedSchema, query: querySchema, limit: limitSchema }, (args: { organizationSlug?: string; regionUrl?: string; query?: string; limit?: number }, adapter) => adapter.listTeams(args));
  registerSentrySimpleTool(server, "sentry_releases", "[Sentry] List recent releases in an organization or project.", { ...orgScopedSchema, projectSlugOrId: z.string().min(1).optional(), query: querySchema, limit: limitSchema }, (args: { organizationSlug?: string; regionUrl?: string; projectSlugOrId?: string; query?: string; limit?: number }, adapter) => adapter.listReleases(args));
  registerSentrySimpleTool(server, "sentry_issues", "[Sentry] Search grouped issues. Use this for issue lists, not event counts or aggregations.", { ...orgScopedSchema, projectSlugOrId: z.string().min(1).optional(), query: querySchema.default("is:unresolved"), sort: issueSortSchema.optional(), limit: limitSchema, collapse: z.enum(["unhandled", "stats", "lifetime", "base"]).optional(), ...timeSchema }, (args: { organizationSlug?: string; regionUrl?: string; projectSlugOrId?: string; query?: string; sort?: SentryIssueSort; limit?: number; collapse?: "unhandled" | "stats" | "lifetime" | "base"; statsPeriod?: string; start?: string; end?: string }, adapter) => adapter.listIssues(args));
  registerSentrySimpleTool(server, "sentry_issue", "[Sentry] Get one issue by short ID or numeric issue ID.", { ...orgScopedSchema, issueId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string }, adapter) => adapter.getIssue(args));
  registerSentrySimpleTool(server, "sentry_issue_details", "[Sentry] Get one issue plus latest event, external issue links, related replay IDs, and existing Seer/autofix state when available. GET-only; does not start analysis.", { ...orgScopedSchema, issueId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string }, adapter) => adapter.getIssueDetails(args));
  registerSentrySimpleTool(server, "sentry_issue_events", "[Sentry] List events for a specific issue.", { ...orgScopedSchema, issueId: z.string().min(1), query: querySchema, sort: z.string().optional(), limit: limitSchema, full: z.boolean().optional(), ...timeSchema }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string; query?: string; sort?: string; limit?: number; full?: boolean; statsPeriod?: string; start?: string; end?: string }, adapter) => adapter.listIssueEvents(args));
  registerSentrySimpleTool(server, "sentry_issue_event", "[Sentry] Get a specific event for an issue. Use eventId='latest' for the latest event.", { ...orgScopedSchema, issueId: z.string().min(1), eventId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string; eventId: string }, adapter) => adapter.getIssueEvent(args));
  registerSentrySimpleTool(server, "sentry_issue_tag_values", "[Sentry] Get tag value distribution for a specific issue, such as url, browser, environment, release, or user.", { ...orgScopedSchema, issueId: z.string().min(1), tagKey: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string; tagKey: string }, adapter) => adapter.getIssueTagValues(args));
  registerSentrySimpleTool(server, "sentry_issue_external_links", "[Sentry] Get external issue tracker links attached to a Sentry issue.", { ...orgScopedSchema, issueId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string }, adapter) => adapter.getIssueExternalLinks(args));
  registerSentrySimpleTool(server, "sentry_issue_autofix_state", "[Sentry] Read existing Seer/autofix state for an issue. GET-only; does not start a new analysis.", { ...orgScopedSchema, issueId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string }, adapter) => adapter.getIssueAutofixState(args));
  registerSentrySimpleTool(server, "sentry_issue_replay_ids", "[Sentry] Find replay IDs related to an issue. Use numeric issueNumericId when known for best accuracy.", { ...orgScopedSchema, issueId: z.string().min(1), issueNumericId: z.union([z.string(), z.number()]).optional(), dataSource: z.enum(["discover", "search_issues"]).optional() }, (args: { organizationSlug?: string; regionUrl?: string; issueId: string; issueNumericId?: string | number; dataSource?: "discover" | "search_issues" }, adapter) => adapter.listReplayIdsForIssue(args));
  registerSentrySimpleTool(server, "sentry_project_dsns", "[Sentry] List client keys and DSNs for a project. Read-only; key secrets are redacted when present.", { ...orgScopedSchema, projectSlugOrId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; projectSlugOrId: string }, adapter) => adapter.listProjectClientKeys(args));
  registerSentrySimpleTool(server, "sentry_event_search", "[Sentry] Search events with Sentry search syntax. Use for event rows, logs, spans, profiles, metrics, counts, and aggregations.", { ...orgScopedSchema, dataset: eventDatasetSchema.optional(), query: querySchema, fields: z.array(z.string().min(1)).max(30).optional(), sort: z.string().optional(), limit: limitSchema, projectId: z.string().optional().describe("Numeric Sentry project ID for the events API project parameter."), ...timeSchema }, (args: { organizationSlug?: string; regionUrl?: string; dataset?: SentryEventDataset; query?: string; fields?: string[]; sort?: string; limit?: number; projectId?: string; statsPeriod?: string; start?: string; end?: string }, adapter) => adapter.searchEvents(args));
  registerSentrySimpleTool(server, "sentry_tags", "[Sentry] List searchable tags/fields for issue or event searches.", { ...orgScopedSchema, dataset: z.enum(["events", "errors", "replays", "search_issues"]).optional(), projectId: z.string().optional(), useCache: z.boolean().optional(), useFlagsBackend: z.boolean().optional(), ...timeSchema }, (args: { organizationSlug?: string; regionUrl?: string; dataset?: "events" | "errors" | "replays" | "search_issues"; projectId?: string; useCache?: boolean; useFlagsBackend?: boolean; statsPeriod?: string; start?: string; end?: string }, adapter) => adapter.listTags(args));
  registerSentrySimpleTool(server, "sentry_trace_meta", "[Sentry] Get high-level metadata for a trace: span count, errors, performance issues, and logs.", { ...orgScopedSchema, traceId: z.string().regex(/^[0-9a-fA-F]{32}$/), statsPeriod: z.string().optional() }, (args: { organizationSlug?: string; regionUrl?: string; traceId: string; statsPeriod?: string }, adapter) => adapter.getTraceMeta(args));
  registerSentrySimpleTool(server, "sentry_trace", "[Sentry] Get trace span tree data by trace ID. Large traces are capped by limit, max 10000.", { ...orgScopedSchema, traceId: z.string().regex(/^[0-9a-fA-F]{32}$/), limit: z.number().int().positive().max(10_000).optional(), project: z.string().optional(), statsPeriod: z.string().optional() }, (args: { organizationSlug?: string; regionUrl?: string; traceId: string; limit?: number; project?: string; statsPeriod?: string }, adapter) => adapter.getTrace(args));
  registerSentrySimpleTool(server, "sentry_replays", "[Sentry] Search session replays. Use this for replay lists, rage/dead clicks, replay users, visited URLs, and replay metadata.", { ...orgScopedSchema, query: querySchema, limit: limitSchema, projectId: z.string().optional(), sort: replaySortSchema.optional(), environment: z.union([z.string(), z.array(z.string())]).optional(), fields: z.array(z.string().min(1)).max(30).optional(), ...timeSchema }, (args: { organizationSlug?: string; regionUrl?: string; query?: string; limit?: number; projectId?: string; sort?: SentryReplaySort; environment?: string | string[]; fields?: string[]; statsPeriod?: string; start?: string; end?: string }, adapter) => adapter.searchReplays(args));
  registerSentrySimpleTool(server, "sentry_replay", "[Sentry] Get one replay by replay ID.", { ...orgScopedSchema, replayId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; replayId: string }, adapter) => adapter.getReplay(args));
  registerSentrySimpleTool(server, "sentry_replay_recording_segments", "[Sentry] Get raw recording segments for a replay. This can be large; prefer sentry_replay for summary metadata first.", { ...orgScopedSchema, replayId: z.string().min(1), projectSlugOrId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; replayId: string; projectSlugOrId: string }, adapter) => adapter.getReplayRecordingSegments(args));
  registerSentrySimpleTool(server, "sentry_event_attachments", "[Sentry] List attachment metadata for an event.", { ...orgScopedSchema, projectSlug: z.string().min(1), eventId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; projectSlug: string; eventId: string }, adapter) => adapter.listEventAttachments(args));
  registerSentrySimpleTool(server, "sentry_event_attachment", "[Sentry] Download one event attachment. Text attachments are returned as text; binary attachments are base64 encoded and capped by maxBytes.", { ...orgScopedSchema, projectSlug: z.string().min(1), eventId: z.string().min(1), attachmentId: z.string().min(1), maxBytes: maxBytesSchema }, (args: { organizationSlug?: string; regionUrl?: string; projectSlug: string; eventId: string; attachmentId: string; maxBytes?: number }, adapter) => adapter.getEventAttachment(args));
  registerSentrySimpleTool(server, "sentry_profile_flamegraph", "[Sentry] Get CPU profiling flamegraph data for a transaction. Project numeric ID is preferred.", { ...orgScopedSchema, projectId: z.union([z.string(), z.number()]), transactionName: z.string().min(1), statsPeriod: z.string().optional() }, (args: { organizationSlug?: string; regionUrl?: string; projectId: string | number; transactionName: string; statsPeriod?: string }, adapter) => adapter.getProfileFlamegraph(args));
  registerSentrySimpleTool(server, "sentry_profile", "[Sentry] Get one transaction profile by profile ID.", { ...orgScopedSchema, projectSlugOrId: z.union([z.string(), z.number()]), profileId: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; projectSlugOrId: string | number; profileId: string }, adapter) => adapter.getTransactionProfile(args));
  registerSentrySimpleTool(server, "sentry_profile_chunk", "[Sentry] Get one continuous profile chunk by profiler ID and time range. Project numeric ID is required by Sentry.", { ...orgScopedSchema, projectId: z.union([z.string(), z.number()]), profilerId: z.string().min(1), start: z.string().min(1), end: z.string().min(1) }, (args: { organizationSlug?: string; regionUrl?: string; projectId: string | number; profilerId: string; start: string; end: string }, adapter) => adapter.getProfileChunk(args));
  registerSentrySimpleTool(server, "sentry_resource", "[Sentry] Fetch a Sentry resource by URL or type and ID. Supports issue, event, trace, span, replay, profile, and breadcrumbs. Prefer specific tools when parameters are already known.", { url: z.string().url().optional(), resourceType: z.enum(["issue", "event", "trace", "span", "replay", "profile", "breadcrumbs"]).optional(), resourceId: z.string().optional(), issueId: z.string().optional(), projectSlugOrId: z.string().optional(), ...orgScopedSchema }, (args: { url?: string; resourceType?: "issue" | "event" | "trace" | "span" | "replay" | "profile" | "breadcrumbs"; resourceId?: string; issueId?: string; projectSlugOrId?: string; organizationSlug?: string; regionUrl?: string }, adapter) => getSentryResource(args, adapter));
  registerSentrySimpleTool(server, "sentry_docs_search", "[Sentry Docs] Search Sentry documentation for SDK setup, instrumentation, configuration, source maps, tracing, profiling, and data scrubbing guidance.", { query: z.string().trim().min(2).max(200), maxResults: z.number().int().min(1).max(10).optional(), guide: z.string().optional() }, (args: { query: string; maxResults?: number; guide?: string }, adapter) => adapter.searchDocs(args));
  registerSentrySimpleTool(server, "sentry_doc", "[Sentry Docs] Fetch raw markdown content for a Sentry documentation page path ending in .md.", { path: z.string().trim().min(1) }, (args: { path: string }, adapter) => adapter.getDoc(args));

  void defaultConfig;
}

function registerSentrySimpleTool<TArgs extends Record<string, unknown>>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, adapter: SentryAdapter) => Promise<unknown>,
) {
  server.registerTool(toolName, { description, inputSchema }, async (args, extra) => {
    const startedAt = Date.now();
    let success = false;
    let adapter: SentryAdapter | null = null;

    try {
      adapter = createSentryAdapter(loadSentryConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra)));
      const result = await handler(args as TArgs, adapter);
      success = true;
      return jsonContent({ ok: true, engine: "sentry", result: redactSecrets(result) });
    } catch (error) {
      return jsonContent({
        ok: false,
        engine: "sentry",
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await adapter?.close().catch(() => undefined);
      auditToolCall({
        toolName,
        engine: "sentry",
        durationMs: Date.now() - startedAt,
        success,
        workspaceId: getWorkspaceIdPlaceholder(),
      });
    }
  });
}

async function getSentryResource(
  args: {
    url?: string;
    resourceType?: "issue" | "event" | "trace" | "span" | "replay" | "profile" | "breadcrumbs";
    resourceId?: string;
    issueId?: string;
    projectSlugOrId?: string;
    organizationSlug?: string;
    regionUrl?: string;
  },
  adapter: SentryAdapter,
) {
  const parsed = args.url ? parseSentryResourceUrl(args.url) : {};
  const resourceType = args.resourceType ?? parsed.resourceType;
  const organizationSlug = args.organizationSlug ?? parsed.organizationSlug;
  const resourceId = args.resourceId ?? parsed.resourceId;
  const issueId = args.issueId ?? parsed.issueId;
  const projectSlugOrId = args.projectSlugOrId ?? parsed.projectSlugOrId;
  const regionUrl = args.regionUrl;

  switch (resourceType) {
    case "issue":
      if (!resourceId) throw new Error("resourceId is required for Sentry issue resources.");
      return adapter.getIssueDetails({ organizationSlug, regionUrl, issueId: resourceId });
    case "event":
      if (!resourceId) throw new Error("resourceId is required for Sentry event resources.");
      if (!issueId) {
        return {
          note: "Sentry event detail lookup requires an issueId. Returning matching issues for this event ID instead.",
          issues: await adapter.listIssues({ organizationSlug, regionUrl, query: resourceId, limit: 5 }),
        };
      }
      return adapter.getIssueEvent({ organizationSlug, regionUrl, issueId, eventId: resourceId });
    case "trace":
      if (!resourceId) throw new Error("resourceId is required for Sentry trace resources.");
      return adapter.getTrace({ organizationSlug, regionUrl, traceId: resourceId });
    case "span": {
      if (!resourceId) throw new Error("resourceId is required for Sentry span resources.");
      const [traceId, spanId] = resourceId.split(":");
      if (!traceId || !spanId) throw new Error("Sentry span resourceId must use <traceId>:<spanId>.");
      return { spanId, trace: await adapter.getTrace({ organizationSlug, regionUrl, traceId }) };
    }
    case "replay":
      if (!resourceId) throw new Error("resourceId is required for Sentry replay resources.");
      return adapter.getReplay({ organizationSlug, regionUrl, replayId: resourceId });
    case "profile":
      if (!resourceId) throw new Error("resourceId is required for Sentry profile resources.");
      if (!projectSlugOrId) throw new Error("projectSlugOrId is required for Sentry profile resources.");
      return adapter.getTransactionProfile({ organizationSlug, regionUrl, projectSlugOrId, profileId: resourceId });
    case "breadcrumbs": {
      const resolvedIssueId = resourceId ?? issueId;
      if (!resolvedIssueId) throw new Error("resourceId or issueId is required for Sentry breadcrumb resources.");
      const latestEvent = await adapter.getIssueEvent({ organizationSlug, regionUrl, issueId: resolvedIssueId, eventId: "latest" });
      return { latestEvent, breadcrumbs: extractBreadcrumbs(latestEvent) };
    }
    default:
      throw new Error("Provide url or resourceType plus resourceId for sentry_resource.");
  }
}

function parseSentryResourceUrl(url: string): {
  resourceType?: "issue" | "event" | "trace" | "span" | "replay" | "profile" | "breadcrumbs";
  organizationSlug?: string;
  resourceId?: string;
  issueId?: string;
  projectSlugOrId?: string;
} {
  const parsedUrl = new URL(url);
  const path = parsedUrl.pathname.split("/").filter(Boolean);
  const organizationSlug = parseOrganizationSlug(parsedUrl, path);
  const issueIndex = path.indexOf("issues");
  if (issueIndex >= 0 && path[issueIndex + 1]) {
    const issueId = path[issueIndex + 1];
    const eventIndex = path.indexOf("events", issueIndex + 2);
    if (eventIndex >= 0 && path[eventIndex + 1]) {
      return { resourceType: "event", organizationSlug, issueId, resourceId: path[eventIndex + 1] };
    }
    return { resourceType: "issue", organizationSlug, resourceId: issueId };
  }

  const traceIndex = path.indexOf("trace");
  if (traceIndex >= 0 && path[traceIndex + 1]) {
    const traceId = path[traceIndex + 1];
    const node = parsedUrl.searchParams.get("node");
    const spanId = node?.startsWith("span-") ? node.slice("span-".length) : undefined;
    return spanId
      ? { resourceType: "span", organizationSlug, resourceId: `${traceId}:${spanId}` }
      : { resourceType: "trace", organizationSlug, resourceId: traceId };
  }

  const replayIndex = path.indexOf("replays");
  if (replayIndex >= 0 && path[replayIndex + 1]) {
    return { resourceType: "replay", organizationSlug, resourceId: path[replayIndex + 1] };
  }

  const profileIndex = path.indexOf("profile");
  if (profileIndex >= 0 && path[profileIndex + 1]) {
    const projectSlugOrId = path[profileIndex + 1];
    const profileId = path[profileIndex + 2] || parsedUrl.searchParams.get("profileId") || undefined;
    if (profileId) return { resourceType: "profile", organizationSlug, projectSlugOrId, resourceId: profileId };
  }

  return { organizationSlug };
}

function parseOrganizationSlug(url: URL, path: string[]) {
  const organizationIndex = path.indexOf("organizations");
  if (organizationIndex >= 0 && path[organizationIndex + 1]) return path[organizationIndex + 1];

  const labels = url.hostname.split(".");
  if (labels.length >= 3 && labels.at(-2) === "sentry" && labels.at(-1) === "io") {
    const subdomain = labels[0];
    if (subdomain !== "sentry" && subdomain !== "us" && subdomain !== "eu" && subdomain !== "de") return subdomain;
  }

  return undefined;
}

function extractBreadcrumbs(value: unknown) {
  if (!value || typeof value !== "object" || !("entries" in value) || !Array.isArray(value.entries)) {
    return [];
  }

  return value.entries.filter((entry) => {
    return Boolean(entry && typeof entry === "object" && "type" in entry && entry.type === "breadcrumbs");
  });
}
