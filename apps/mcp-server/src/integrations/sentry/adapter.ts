import { redactSecrets } from "../../security/redaction.js";
import { isSentryConfigured, type SentryConfig } from "./config.js";

export type SentryIssueSort = "date" | "freq" | "new" | "user";
export type SentryEventDataset = "errors" | "spans" | "logs" | "metrics" | "profiles";
export type SentryReplaySort = "-started_at" | "started_at" | "-count_errors" | "-count_rage_clicks" | "-count_dead_clicks" | "-duration" | "duration";

export interface SentryOrganizationInput {
  query?: string;
  limit?: number;
}

export interface SentryOrganizationScopedInput {
  organizationSlug?: string;
  regionUrl?: string;
}

export interface SentryListInput extends SentryOrganizationScopedInput {
  query?: string;
  limit?: number;
}

export interface SentryReleaseInput extends SentryListInput {
  projectSlugOrId?: string;
}

export interface SentryIssueSearchInput extends SentryListInput {
  projectSlugOrId?: string;
  sort?: SentryIssueSort;
  statsPeriod?: string;
  start?: string;
  end?: string;
  collapse?: "unhandled" | "stats" | "lifetime" | "base";
}

export interface SentryIssueInput extends SentryOrganizationScopedInput {
  issueId: string;
}

export interface SentryIssueEventsInput extends SentryIssueInput {
  query?: string;
  limit?: number;
  sort?: string;
  statsPeriod?: string;
  start?: string;
  end?: string;
  full?: boolean;
}

export interface SentryIssueEventInput extends SentryIssueInput {
  eventId: string;
}

export interface SentryIssueTagValuesInput extends SentryIssueInput {
  tagKey: string;
}

export interface SentryProjectInput extends SentryOrganizationScopedInput {
  projectSlugOrId: string;
}

export interface SentryEventSearchInput extends SentryOrganizationScopedInput {
  dataset?: SentryEventDataset;
  query?: string;
  fields?: string[];
  sort?: string;
  limit?: number;
  projectId?: string;
  statsPeriod?: string;
  start?: string;
  end?: string;
}

export interface SentryTagsInput extends SentryOrganizationScopedInput {
  dataset?: "events" | "errors" | "replays" | "search_issues";
  projectId?: string;
  statsPeriod?: string;
  start?: string;
  end?: string;
  useCache?: boolean;
  useFlagsBackend?: boolean;
}

export interface SentryTraceMetaInput extends SentryOrganizationScopedInput {
  traceId: string;
  statsPeriod?: string;
}

export interface SentryTraceInput extends SentryTraceMetaInput {
  limit?: number;
  project?: string;
}

export interface SentryReplaySearchInput extends SentryOrganizationScopedInput {
  query?: string;
  limit?: number;
  projectId?: string;
  sort?: SentryReplaySort;
  environment?: string | string[];
  statsPeriod?: string;
  start?: string;
  end?: string;
  fields?: string[];
}

export interface SentryReplayInput extends SentryOrganizationScopedInput {
  replayId: string;
}

export interface SentryReplayRecordingSegmentsInput extends SentryReplayInput {
  projectSlugOrId: string;
}

export interface SentryEventAttachmentInput extends SentryOrganizationScopedInput {
  projectSlug: string;
  eventId: string;
  attachmentId?: string;
  maxBytes?: number;
}

export interface SentryProfileFlamegraphInput extends SentryOrganizationScopedInput {
  projectId: string | number;
  transactionName: string;
  statsPeriod?: string;
}

export interface SentryTransactionProfileInput extends SentryOrganizationScopedInput {
  projectSlugOrId: string | number;
  profileId: string;
}

export interface SentryProfileChunkInput extends SentryOrganizationScopedInput {
  projectId: string | number;
  profilerId: string;
  start: string;
  end: string;
}

export interface SentryDocsSearchInput {
  query: string;
  maxResults?: number;
  guide?: string;
}

export interface SentryDocInput {
  path: string;
}

export interface SentryAdapter {
  engine: "sentry";
  getAuthenticatedUser(): Promise<unknown>;
  listOrganizations(input?: SentryOrganizationInput): Promise<unknown>;
  getOrganization(input: SentryOrganizationScopedInput): Promise<unknown>;
  listProjects(input: SentryListInput): Promise<unknown>;
  getProject(input: SentryProjectInput): Promise<unknown>;
  listTeams(input: SentryListInput): Promise<unknown>;
  listReleases(input: SentryReleaseInput): Promise<unknown>;
  listIssues(input: SentryIssueSearchInput): Promise<unknown>;
  getIssue(input: SentryIssueInput): Promise<unknown>;
  getIssueDetails(input: SentryIssueInput): Promise<unknown>;
  listIssueEvents(input: SentryIssueEventsInput): Promise<unknown>;
  getIssueEvent(input: SentryIssueEventInput): Promise<unknown>;
  getIssueTagValues(input: SentryIssueTagValuesInput): Promise<unknown>;
  getIssueExternalLinks(input: SentryIssueInput): Promise<unknown>;
  getIssueAutofixState(input: SentryIssueInput): Promise<unknown>;
  listReplayIdsForIssue(input: SentryIssueInput & { issueNumericId?: string | number; dataSource?: "discover" | "search_issues" }): Promise<unknown>;
  listProjectClientKeys(input: SentryProjectInput): Promise<unknown>;
  searchEvents(input: SentryEventSearchInput): Promise<unknown>;
  listTags(input: SentryTagsInput): Promise<unknown>;
  getTraceMeta(input: SentryTraceMetaInput): Promise<unknown>;
  getTrace(input: SentryTraceInput): Promise<unknown>;
  searchReplays(input: SentryReplaySearchInput): Promise<unknown>;
  getReplay(input: SentryReplayInput): Promise<unknown>;
  getReplayRecordingSegments(input: SentryReplayRecordingSegmentsInput): Promise<unknown>;
  listEventAttachments(input: SentryEventAttachmentInput): Promise<unknown>;
  getEventAttachment(input: Required<Pick<SentryEventAttachmentInput, "projectSlug" | "eventId" | "attachmentId">> & SentryOrganizationScopedInput & { maxBytes?: number }): Promise<unknown>;
  getProfileFlamegraph(input: SentryProfileFlamegraphInput): Promise<unknown>;
  getTransactionProfile(input: SentryTransactionProfileInput): Promise<unknown>;
  getProfileChunk(input: SentryProfileChunkInput): Promise<unknown>;
  searchDocs(input: SentryDocsSearchInput): Promise<unknown>;
  getDoc(input: SentryDocInput): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

type QueryValue = string | number | boolean | Array<string | number | boolean> | undefined;

const recommendedEventFields: Record<SentryEventDataset, string[]> = {
  errors: ["issue", "title", "project", "timestamp", "level", "message", "error.type", "culprit"],
  logs: ["timestamp", "project", "message", "severity", "trace"],
  spans: ["id", "span.op", "span.description", "span.duration", "transaction", "timestamp", "project", "trace"],
  metrics: ["id", "timestamp", "project", "trace", "metric.name", "metric.type", "metric.unit", "value"],
  profiles: ["project", "profile.id", "profiler.id", "thread.id", "timestamp", "transaction", "release", "environment", "trace"],
};

export class SentryApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SentryApiError";
  }
}

export function createSentryAdapter(config: SentryConfig): SentryAdapter {
  function assertConfigured() {
    if (!isSentryConfigured(config)) {
      throw new Error("Sentry is not configured. Set SENTRY_ACCESS_TOKEN or pass X-Sentry-Access-Token.");
    }
  }

  async function requestJson(
    path: string,
    params?: Record<string, QueryValue>,
    options?: { regionUrl?: string; mainSaasApi?: boolean },
  ) {
    assertConfigured();

    const url = buildApiUrl(path, options);
    appendQueryParams(url.searchParams, params);

    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(config.timeoutMs),
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();

    if (!response.ok) {
      throw new SentryApiError(
        `Sentry request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
        response.status,
      );
    }

    return body;
  }

  async function requestRaw(
    path: string,
    options?: { regionUrl?: string; maxBytes?: number; accept?: string },
  ) {
    assertConfigured();

    const url = buildApiUrl(path, options);
    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(config.timeoutMs),
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: options?.accept ?? "*/*",
      },
    });

    if (!response.ok) {
      const contentType = response.headers.get("content-type") ?? "";
      const body = contentType.includes("application/json") ? await response.json() : await response.text();
      throw new SentryApiError(
        `Sentry request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
        response.status,
      );
    }

    const contentLength = Number.parseInt(response.headers.get("content-length") ?? "", 10);
    const maxBytes = options?.maxBytes ?? 1_000_000;
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new Error(`Sentry attachment is ${contentLength} bytes, above maxBytes ${maxBytes}.`);
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > maxBytes) {
      throw new Error(`Sentry attachment is ${arrayBuffer.byteLength} bytes, above maxBytes ${maxBytes}.`);
    }

    return {
      url: response.url,
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
      bytes: new Uint8Array(arrayBuffer),
    };
  }

  function resolveOrganizationSlug(value?: string) {
    const organizationSlug = value ?? config.organizationSlug;
    if (!organizationSlug) {
      throw new Error("Sentry organizationSlug is required. Pass it to the tool or set X-Sentry-Organization.");
    }

    return organizationSlug;
  }

  return {
    engine: "sentry",

    getAuthenticatedUser() {
      return requestJson("/auth/", undefined, { mainSaasApi: true });
    },

    async listOrganizations(input = {}) {
      const limit = capLimit(input.limit);
      const params = { per_page: limit, query: input.query };

      if (isSentrySaasBase()) {
        try {
          const regionsBody = await requestJson("/users/me/regions/", undefined, { mainSaasApi: true });
          const regions = extractRegionUrls(regionsBody);

          if (regions.length > 0) {
            const organizationLists = await Promise.all(
              regions.map((regionUrl) => requestJson("/organizations/", params, { regionUrl })),
            );
            const organizations = organizationLists.flatMap((list) => Array.isArray(list) ? list : []);
            return dedupeOrganizations(organizations).slice(0, limit);
          }
        } catch (error) {
          if (!(error instanceof SentryApiError) || error.status !== 404) throw error;
        }
      }

      return requestJson("/organizations/", params);
    },

    getOrganization(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/`, undefined, input);
    },

    listProjects(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/projects/`, {
        per_page: capLimit(input.limit),
        query: input.query,
      }, input);
    },

    getProject(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlugOrId)}/`,
        undefined,
        input,
      );
    },

    listTeams(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/teams/`, {
        per_page: capLimit(input.limit),
        query: input.query,
      }, input);
    },

    listReleases(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const path = input.projectSlugOrId
        ? `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlugOrId)}/releases/`
        : `/organizations/${encodePathSegment(organizationSlug)}/releases/`;

      return requestJson(path, {
        per_page: capLimit(input.limit),
        query: input.query,
      }, input);
    },

    listIssues(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const path = input.projectSlugOrId
        ? `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlugOrId)}/issues/`
        : `/organizations/${encodePathSegment(organizationSlug)}/issues/`;
      const params = new URLSearchParams();
      params.set("per_page", String(capLimit(input.limit ?? 10)));
      params.set("query", input.query ?? "is:unresolved");
      params.set("sort", input.sort ?? "date");
      params.append("collapse", input.collapse ?? "unhandled");
      applyTimeParams(params, input.statsPeriod ?? "24h", input.start, input.end);

      return requestJson(`${path}?${params.toString()}`, undefined, input);
    },

    getIssue(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/`,
        undefined,
        input,
      );
    },

    async getIssueDetails(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const issue = await this.getIssue(input) as Record<string, unknown>;
      const issueId = typeof issue.id === "string" || typeof issue.id === "number" ? String(issue.id) : input.issueId;
      const replayDataSource = issue.issueCategory === "error" || issue.type === "error" ? "discover" : "search_issues";
      const [latestEvent, externalIssues, autofixState, replayIds] = await Promise.all([
        this.getIssueEvent({ ...input, organizationSlug, issueId, eventId: "latest" }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) })),
        this.getIssueExternalLinks({ ...input, organizationSlug, issueId }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) })),
        this.getIssueAutofixState({ ...input, organizationSlug, issueId }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) })),
        this.listReplayIdsForIssue({ ...input, organizationSlug, issueId, issueNumericId: issueId, dataSource: replayDataSource }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) })),
      ]);

      return { issue, latestEvent, externalIssues, autofixState, replayIds };
    },

    listIssueEvents(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const params = new URLSearchParams();
      params.set("per_page", String(capLimit(input.limit ?? 50)));
      if (input.query) params.set("query", input.query);
      if (input.sort) params.set("sort", input.sort);
      if (input.full !== undefined) params.set("full", input.full ? "true" : "false");
      applyTimeParams(params, input.statsPeriod, input.start, input.end);

      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/events/?${params.toString()}`,
        undefined,
        input,
      );
    },

    getIssueEvent(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/events/${encodePathSegment(input.eventId)}/`,
        undefined,
        input,
      );
    },

    getIssueTagValues(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/tags/${encodePathSegment(input.tagKey)}/`,
        undefined,
        input,
      );
    },

    getIssueExternalLinks(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/external-issues/`,
        undefined,
        input,
      );
    },

    getIssueAutofixState(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/issues/${encodePathSegment(input.issueId)}/autofix/`,
        undefined,
        input,
      );
    },

    listReplayIdsForIssue(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const issueId = input.issueNumericId ?? input.issueId;
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/replay-count/`, {
        returnIds: "true",
        query: `issue.id:[${issueId}]`,
        data_source: input.dataSource ?? "discover",
        statsPeriod: "90d",
        project: "-1",
      }, input);
    },

    listProjectClientKeys(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlugOrId)}/keys/`,
        undefined,
        input,
      );
    },

    searchEvents(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const dataset = input.dataset ?? "errors";
      const fields = input.fields?.length ? input.fields : recommendedEventFields[dataset];
      const params = new URLSearchParams();
      params.set("per_page", String(capLimit(input.limit ?? 10)));
      params.set("query", input.query ?? "");
      params.set("dataset", dataset === "metrics" ? "tracemetrics" : dataset);
      params.set("sort", input.sort ?? "-timestamp");
      if (input.projectId) params.set("project", input.projectId);
      if (dataset === "spans") params.set("sampling", "NORMAL");
      for (const field of fields) params.append("field", field);
      applyTimeParams(params, input.statsPeriod ?? "14d", input.start, input.end);

      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/events/?${params.toString()}`, undefined, input);
    },

    listTags(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const params = new URLSearchParams();
      if (input.dataset) params.set("dataset", input.dataset);
      if (input.projectId) params.set("project", input.projectId);
      if (input.useCache !== undefined) params.set("useCache", input.useCache ? "1" : "0");
      if (input.useFlagsBackend !== undefined) params.set("useFlagsBackend", input.useFlagsBackend ? "1" : "0");
      applyTimeParams(params, input.statsPeriod, input.start, input.end);

      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/tags/?${params.toString()}`, undefined, input);
    },

    getTraceMeta(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/trace-meta/${encodePathSegment(input.traceId)}/`,
        { statsPeriod: input.statsPeriod ?? "14d" },
        input,
      );
    },

    getTrace(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/trace/${encodePathSegment(input.traceId)}/`,
        {
          limit: capLargeLimit(input.limit, 10_000, 1_000),
          project: input.project ?? "-1",
          statsPeriod: input.statsPeriod ?? "14d",
        },
        input,
      );
    },

    searchReplays(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const params = new URLSearchParams();
      if (input.query) params.set("query", input.query);
      params.set("per_page", String(capLimit(input.limit ?? 10)));
      if (input.projectId) params.append("project", input.projectId);
      if (input.sort) params.set("sort", input.sort);
      const environments = Array.isArray(input.environment) ? input.environment : input.environment ? [input.environment] : [];
      for (const environment of environments) params.append("environment", environment);
      for (const field of input.fields ?? []) params.append("field", field);
      applyTimeParams(params, input.statsPeriod ?? "14d", input.start, input.end);

      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/replays/?${params.toString()}`, undefined, input);
    },

    getReplay(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/organizations/${encodePathSegment(organizationSlug)}/replays/${encodePathSegment(input.replayId)}/`,
        undefined,
        input,
      );
    },

    getReplayRecordingSegments(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlugOrId)}/replays/${encodePathSegment(input.replayId)}/recording-segments/`,
        { download: "true" },
        input,
      );
    },

    listEventAttachments(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlug)}/events/${encodePathSegment(input.eventId)}/attachments/`,
        undefined,
        input,
      );
    },

    async getEventAttachment(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      const attachments = await this.listEventAttachments(input) as Array<Record<string, unknown>>;
      const attachment = attachments.find((item) => String(item.id) === input.attachmentId);
      const raw = await requestRaw(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(input.projectSlug)}/events/${encodePathSegment(input.eventId)}/attachments/${encodePathSegment(input.attachmentId)}/?download=1`,
        { ...input, maxBytes: input.maxBytes, accept: "*/*" },
      );
      const isText = raw.contentType.startsWith("text/") || raw.contentType.includes("json") || raw.contentType.includes("xml");

      return {
        attachment,
        downloadUrl: raw.url,
        contentType: raw.contentType,
        byteLength: raw.bytes.byteLength,
        text: isText ? new TextDecoder().decode(raw.bytes) : undefined,
        base64: isText ? undefined : bytesToBase64(raw.bytes),
      };
    },

    getProfileFlamegraph(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/profiling/flamegraph/`, {
        project: input.projectId,
        query: `event.type:transaction transaction:"${escapeSentrySearchValue(input.transactionName)}"`,
        statsPeriod: input.statsPeriod ?? "7d",
      }, input);
    },

    getTransactionProfile(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(
        `/projects/${encodePathSegment(organizationSlug)}/${encodePathSegment(String(input.projectSlugOrId))}/profiling/profiles/${encodePathSegment(input.profileId)}/`,
        undefined,
        input,
      );
    },

    getProfileChunk(input) {
      const organizationSlug = resolveOrganizationSlug(input.organizationSlug);
      return requestJson(`/organizations/${encodePathSegment(organizationSlug)}/profiling/chunks/`, {
        profiler_id: input.profilerId,
        project: input.projectId,
        start: input.start,
        end: input.end,
      }, input);
    },

    async searchDocs(input) {
      const response = await fetch("https://mcp.sentry.dev/api/search", {
        method: "POST",
        signal: AbortSignal.timeout(Math.min(config.timeoutMs, 15_000)),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: input.query,
          maxResults: Math.min(Math.max(Math.trunc(input.maxResults ?? 3), 1), 10),
          guide: input.guide ?? null,
        }),
      });
      const contentType = response.headers.get("content-type") ?? "";
      const body = contentType.includes("application/json") ? await response.json() : await response.text();
      if (!response.ok) {
        throw new SentryApiError(`Sentry docs search failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`, response.status);
      }

      return body;
    },

    async getDoc(input) {
      if (!input.path.endsWith(".md")) {
        throw new Error("Sentry documentation path must end with .md.");
      }
      const url = new URL(input.path, "https://docs.sentry.io");
      if (url.hostname !== "docs.sentry.io" && url.hostname !== "develop.sentry.io") {
        throw new Error("Sentry documentation can only be fetched from docs.sentry.io or develop.sentry.io.");
      }
      const response = await fetch(url, {
        method: "GET",
        signal: AbortSignal.timeout(Math.min(config.timeoutMs, 15_000)),
        headers: { Accept: "text/plain, text/markdown" },
      });
      const text = await response.text();
      if (!response.ok) {
        throw new SentryApiError(`Sentry documentation request failed with ${response.status}: ${text}`, response.status);
      }
      if (text.trimStart().startsWith("<!DOCTYPE") || text.trimStart().startsWith("<html")) {
        throw new Error("Sentry documentation request returned HTML instead of markdown. Check the .md path.");
      }

      return { path: input.path, content: text };
    },

    async healthCheck() {
      if (!isSentryConfigured(config)) return false;
      await requestJson("/auth/", undefined, { mainSaasApi: true });
      return true;
    },

    async close() {
      // Uses one-shot fetch calls; no persistent client to close.
    },
  };

  function capLimit(value: number | undefined) {
    if (!Number.isFinite(value) || value === undefined) return config.maxResults;
    return Math.min(Math.max(Math.trunc(value), 1), config.maxResults);
  }

  function capLargeLimit(value: number | undefined, max: number, fallback: number) {
    if (!Number.isFinite(value) || value === undefined) return fallback;
    return Math.min(Math.max(Math.trunc(value), 1), max);
  }

  function buildApiUrl(path: string, options?: { regionUrl?: string; mainSaasApi?: boolean }) {
    const base = options?.mainSaasApi && isSentrySaasBase()
      ? mainSaasApiBase()
      : options?.regionUrl ?? config.regionUrl ?? config.apiBase;

    return new URL(`/api/0${path}`, base);
  }

  function isSentrySaasBase() {
    const hostname = new URL(config.apiBase).hostname;
    return hostname === "sentry.io" || hostname.endsWith(".sentry.io");
  }

  function mainSaasApiBase() {
    const protocol = new URL(config.apiBase).protocol;
    return `${protocol}//sentry.io`;
  }
}

function appendQueryParams(searchParams: URLSearchParams, params?: Record<string, QueryValue>) {
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) searchParams.append(key, String(item));
    } else {
      searchParams.set(key, String(value));
    }
  }
}

function applyTimeParams(searchParams: URLSearchParams, statsPeriod?: string, start?: string, end?: string) {
  if (statsPeriod && (start || end)) {
    throw new Error("Use either Sentry statsPeriod or start/end, not both.");
  }
  if ((start && !end) || (!start && end)) {
    throw new Error("Sentry start and end must be provided together.");
  }
  if (statsPeriod) {
    searchParams.set("statsPeriod", statsPeriod);
  } else if (start && end) {
    searchParams.set("start", start);
    searchParams.set("end", end);
  }
}

function extractRegionUrls(value: unknown) {
  if (!value || typeof value !== "object" || !("regions" in value) || !Array.isArray(value.regions)) {
    return [];
  }

  return value.regions.flatMap((region) => {
    if (!region || typeof region !== "object" || !("url" in region) || typeof region.url !== "string") {
      return [];
    }

    return [new URL(region.url).origin];
  });
}

function dedupeOrganizations(organizations: unknown[]) {
  const byKey = new Map<string, unknown>();

  for (const organization of organizations) {
    if (!organization || typeof organization !== "object") continue;
    const slug = "slug" in organization && typeof organization.slug === "string" ? organization.slug : "";
    const regionUrl = "links" in organization && organization.links && typeof organization.links === "object" &&
      "regionUrl" in organization.links && typeof organization.links.regionUrl === "string"
      ? organization.links.regionUrl
      : "";
    byKey.set(`${slug}:${regionUrl}`, organization);
  }

  return [...byKey.values()];
}

function encodePathSegment(value: string) {
  return encodeURIComponent(value);
}

function escapeSentrySearchValue(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function bytesToBase64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64");
}
