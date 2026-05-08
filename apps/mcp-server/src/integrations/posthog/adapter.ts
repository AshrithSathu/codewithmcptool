import { addHogqlLimitIfMissing } from "../../security/hogql-policy.js";
import { redactSecrets } from "../../security/redaction.js";
import { isPosthogConfigured, type PosthogConfig } from "./config.js";

export interface PosthogHogqlQueryInput {
  query: string;
  limit: number;
  name?: string;
  refresh?: PosthogRefreshMode;
}

export type PosthogRefreshMode =
  | "blocking"
  | "async"
  | "force_blocking"
  | "force_async"
  | "force_cache"
  | "lazy_async"
  | "async_except_on_cache_miss";

export interface PosthogQueryInput {
  query: Record<string, unknown>;
  name?: string;
  refresh?: PosthogRefreshMode;
  clientQueryId?: string;
  filtersOverride?: Record<string, unknown>;
  variablesOverride?: Record<string, unknown>;
}

export interface PosthogAdapter {
  engine: "posthog";
  executeHogql(input: PosthogHogqlQueryInput): Promise<unknown>;
  executeQuery(input: PosthogQueryInput): Promise<unknown>;
  getQueryStatus(queryId: string): Promise<unknown>;
  getProjectInfo(): Promise<unknown>;
  getSchema(limit: number): Promise<unknown>;
  getProjectApi(path: string, queryParams?: Record<string, string | number | boolean>): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

export function createPosthogAdapter(config: PosthogConfig): PosthogAdapter {
  function assertConfigured() {
    if (!isPosthogConfigured(config)) {
      throw new Error(
        "PostHog is not configured. Set POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY.",
      );
    }
  }

  async function requestJson(path: string, init: RequestInit = {}) {
    assertConfigured();

    const response = await fetch(buildUrl(path), {
      ...init,
      signal: AbortSignal.timeout(config.timeoutMs),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.personalApiKey}`,
        ...Object.fromEntries(new Headers(init.headers).entries()),
      },
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      throw new Error(
        `PostHog request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
      );
    }

    return body;
  }

  return {
    engine: "posthog",

    executeHogql(input) {
      const query = addHogqlLimitIfMissing(input.query, input.limit);

      return executeQueryRequest({
        query: {
          kind: "HogQLQuery",
          query,
        },
        name: input.name ?? "mcp_hogql_query",
        refresh: input.refresh ?? "blocking",
      });
    },

    executeQuery(input) {
      return executeQueryRequest(input);
    },

    getQueryStatus(queryId) {
      return requestJson(
        `/api/projects/${encodeURIComponent(config.projectId)}/query/${encodeURIComponent(queryId)}/`,
      );
    },

    getProjectInfo() {
      return requestJson(`/api/projects/${encodeURIComponent(config.projectId)}/`);
    },

    async getSchema(limit) {
      const searchParams = new URLSearchParams({ limit: String(limit) });
      const [eventDefinitions, propertyDefinitions] = await Promise.all([
        requestJson(
          `/api/projects/${encodeURIComponent(config.projectId)}/event_definitions/?${searchParams.toString()}`,
        ),
        requestJson(
          `/api/projects/${encodeURIComponent(config.projectId)}/property_definitions/?${searchParams.toString()}`,
        ),
      ]);

      return { eventDefinitions, propertyDefinitions };
    },

    getProjectApi(path, queryParams) {
      return requestJson(buildProjectScopedPath(config, path, queryParams));
    },

    async healthCheck() {
      if (!isPosthogConfigured(config)) return false;

      await requestJson(`/api/projects/${encodeURIComponent(config.projectId)}/`);
      return true;
    },

    async close() {
      // Uses one-shot fetch calls; no persistent client to close.
    },
  };

  function buildUrl(path: string) {
    return new URL(path, config.host);
  }

  function executeQueryRequest(input: PosthogQueryInput) {
    return requestJson(`/api/projects/${encodeURIComponent(config.projectId)}/query/`, {
      method: "POST",
      body: JSON.stringify({
        query: input.query,
        name: input.name ?? "mcp_posthog_query",
        refresh: input.refresh ?? "blocking",
        client_query_id: input.clientQueryId,
        filters_override: input.filtersOverride,
        variables_override: input.variablesOverride,
      }),
    });
  }
}

function buildProjectScopedPath(
  config: PosthogConfig,
  path: string,
  queryParams?: Record<string, string | number | boolean>,
) {
  const projectPrefix = `/api/projects/${encodeURIComponent(config.projectId)}/`;
  let url: URL;

  if (/^https?:\/\//i.test(path)) {
    url = new URL(path);
    const expectedHost = new URL(config.host);

    if (url.origin !== expectedHost.origin) {
      throw new Error("PostHog API URL must use the configured POSTHOG_HOST origin.");
    }

    assertProjectScopedPath(url, projectPrefix);
  } else {
    const trimmedPath = path.trim().replace(/^\/+/, "");
    const normalizedPath = trimmedPath.startsWith("api/projects/")
      ? `/${trimmedPath}`
      : `${projectPrefix}${trimmedPath}`;
    url = new URL(normalizedPath, config.host);
    assertProjectScopedPath(url, projectPrefix);
  }

  for (const [key, value] of Object.entries(queryParams ?? {})) {
    url.searchParams.set(key, String(value));
  }

  return `${url.pathname}${url.search}`;
}

function assertProjectScopedPath(url: URL, projectPrefix: string) {
  if (!url.pathname.startsWith(projectPrefix)) {
    throw new Error("PostHog API URL must be scoped to the configured project.");
  }
}
