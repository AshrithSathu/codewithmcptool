import { createSign } from "node:crypto";
import { redactSecrets } from "../../security/redaction.js";
import { isGcpLoggingConfigured, type GcpLoggingConfig, type GcpLoggingServiceAccountKey } from "./config.js";

export interface GcpLoggingProjectInput {
  projectId?: string;
}

export interface GcpLoggingPageInput {
  pageSize?: number;
  pageToken?: string;
}

export interface GcpLoggingListEntriesInput extends GcpLoggingProjectInput, GcpLoggingPageInput {
  resourceNames?: string[];
  filter?: string;
  orderBy?: "timestamp asc" | "timestamp desc";
  startTime?: string;
  endTime?: string;
  minSeverity?: "DEBUG" | "INFO" | "NOTICE" | "WARNING" | "ERROR" | "CRITICAL" | "ALERT" | "EMERGENCY";
}

export interface GcpLoggingListLogNamesInput extends GcpLoggingProjectInput, GcpLoggingPageInput {
  parent?: string;
  resourceNames?: string[];
}

export interface GcpLoggingListBucketsInput extends GcpLoggingProjectInput, GcpLoggingPageInput {
  parent?: string;
  location?: string;
}

export interface GcpLoggingBucketInput extends GcpLoggingProjectInput {
  name?: string;
  bucketId?: string;
  location?: string;
}

export interface GcpLoggingListViewsInput extends GcpLoggingProjectInput, GcpLoggingPageInput {
  parent?: string;
  bucketId?: string;
  location?: string;
}

export interface GcpLoggingViewInput extends GcpLoggingBucketInput {
  viewId?: string;
}

export interface GcpLoggingListMetricsInput extends GcpLoggingProjectInput, GcpLoggingPageInput {
  parent?: string;
}

export interface GcpLoggingListResourceDescriptorsInput extends GcpLoggingPageInput {}

export interface GcpLoggingAdapter {
  engine: "gcp-logging";
  getAuthInfo(): Promise<unknown>;
  listLogEntries(input?: GcpLoggingListEntriesInput): Promise<unknown>;
  listLogNames(input?: GcpLoggingListLogNamesInput): Promise<unknown>;
  listBuckets(input?: GcpLoggingListBucketsInput): Promise<unknown>;
  getBucket(input: GcpLoggingBucketInput): Promise<unknown>;
  listViews(input?: GcpLoggingListViewsInput): Promise<unknown>;
  getView(input: GcpLoggingViewInput): Promise<unknown>;
  listLogMetrics(input?: GcpLoggingListMetricsInput): Promise<unknown>;
  listMonitoredResourceDescriptors(input?: GcpLoggingListResourceDescriptorsInput): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

type QueryValue = string | number | boolean | string[] | undefined;

export class GcpLoggingApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GcpLoggingApiError";
  }
}

export function createGcpLoggingAdapter(config: GcpLoggingConfig): GcpLoggingAdapter {
  let serviceAccountTokenPromise: Promise<string> | null = null;

  function assertConfigured() {
    if (!isGcpLoggingConfigured(config)) {
      throw new Error("Google Cloud Logging is not configured. Pass X-GCP-Project-Id and X-GCP-Access-Token, or pass a request-scoped service account key.");
    }
  }

  async function requestJson<T>(
    path: string,
    options?: {
      method?: "GET" | "POST";
      params?: Record<string, QueryValue>;
      body?: Record<string, unknown>;
    },
  ): Promise<T> {
    assertConfigured();

    const url = new URL(path, config.apiBase);
    appendQueryParams(url.searchParams, options?.params);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${await getAccessToken()}`,
      Accept: "application/json",
    };

    if (options?.body) headers["Content-Type"] = "application/json";

    const response = await fetch(url, {
      method: options?.method ?? "GET",
      signal: AbortSignal.timeout(config.timeoutMs),
      headers,
      body: options?.body ? JSON.stringify(removeUndefined(options.body)) : undefined,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();

    if (!response.ok) {
      throw new GcpLoggingApiError(
        `Google Cloud Logging request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
        response.status,
      );
    }

    return body as T;
  }

  async function getAccessToken() {
    if (config.accessToken) return config.accessToken;
    if (!config.serviceAccountKey) {
      throw new Error("Google Cloud Logging requires X-GCP-Access-Token or a service account key header.");
    }

    serviceAccountTokenPromise ??= mintServiceAccountAccessToken(config.serviceAccountKey, config.scopes, config.timeoutMs);
    return serviceAccountTokenPromise;
  }

  function resolveProjectId(projectId: string | undefined) {
    const value = projectId ?? config.projectId;
    if (!value) throw new Error("GCP projectId is required. Pass projectId or set X-GCP-Project-Id.");
    return value;
  }

  function resolveProjectParent(projectId: string | undefined) {
    return `projects/${resolveProjectId(projectId)}`;
  }

  function resolveLocationParent(projectId: string | undefined, location: string | undefined) {
    return `${resolveProjectParent(projectId)}/locations/${location ?? config.location}`;
  }

  function resolveBucketName(input: GcpLoggingBucketInput) {
    if (input.name) return input.name;
    if (!input.bucketId) throw new Error("GCP Logging bucket name or bucketId is required.");

    return `${resolveLocationParent(input.projectId, input.location)}/buckets/${input.bucketId}`;
  }

  function resolveViewsParent(input: GcpLoggingListViewsInput | undefined) {
    if (input?.parent) return input.parent;
    const bucketId = input?.bucketId ?? "_Default";

    return `${resolveLocationParent(input?.projectId, input?.location)}/buckets/${bucketId}`;
  }

  function resolveViewName(input: GcpLoggingViewInput) {
    if (input.name) return input.name;
    if (!input.viewId) throw new Error("GCP Logging view name or viewId is required.");

    return `${resolveBucketName({ projectId: input.projectId, bucketId: input.bucketId ?? "_Default", location: input.location })}/views/${input.viewId}`;
  }

  return {
    engine: "gcp-logging",

    async getAuthInfo() {
      assertConfigured();

      return {
        projectId: config.projectId,
        location: config.location,
        authType: config.accessToken ? "access_token" : "service_account",
        scopes: config.accessToken ? undefined : config.scopes,
        apiBase: config.apiBase,
      };
    },

    listLogEntries(input = {}) {
      const resourceNames = input.resourceNames?.length ? input.resourceNames : [resolveProjectParent(input.projectId)];
      const filter = buildLogFilter(input);

      return requestJson("/v2/entries:list", {
        method: "POST",
        body: {
          resourceNames,
          filter,
          orderBy: input.orderBy ?? "timestamp desc",
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    listLogNames(input = {}) {
      const parent = input.parent ?? resolveProjectParent(input.projectId);

      return requestJson(`/v2/${encodeResourcePath(parent)}/logs`, {
        params: {
          resourceNames: input.resourceNames,
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    listBuckets(input = {}) {
      const parent = input.parent ?? resolveLocationParent(input.projectId, input.location);

      return requestJson(`/v2/${encodeResourcePath(parent)}/buckets`, {
        params: {
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    getBucket(input) {
      return requestJson(`/v2/${encodeResourcePath(resolveBucketName(input))}`);
    },

    listViews(input = {}) {
      return requestJson(`/v2/${encodeResourcePath(resolveViewsParent(input))}/views`, {
        params: {
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    getView(input) {
      return requestJson(`/v2/${encodeResourcePath(resolveViewName(input))}`);
    },

    listLogMetrics(input = {}) {
      const parent = input.parent ?? resolveProjectParent(input.projectId);

      return requestJson(`/v2/${encodeResourcePath(parent)}/metrics`, {
        params: {
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    listMonitoredResourceDescriptors(input = {}) {
      return requestJson("/v2/monitoredResourceDescriptors", {
        params: {
          pageSize: capPageSize(input.pageSize),
          pageToken: input.pageToken,
        },
      });
    },

    async healthCheck() {
      if (!isGcpLoggingConfigured(config)) return false;
      await this.listLogNames({ pageSize: 1 });
      return true;
    },

    async close() {
      // Uses one-shot fetch calls; no persistent client to close.
    },
  };

  function capPageSize(value: number | undefined) {
    if (!Number.isFinite(value) || value === undefined) return config.maxResults;
    return Math.min(Math.max(Math.trunc(value), 1), config.maxResults);
  }
}

async function mintServiceAccountAccessToken(
  serviceAccountKey: GcpLoggingServiceAccountKey,
  scopes: string[],
  timeoutMs: number,
) {
  const tokenUri = serviceAccountKey.token_uri || "https://oauth2.googleapis.com/token";
  const nowSeconds = Math.floor(Date.now() / 1000);
  const jwt = signJwt(
    {
      alg: "RS256",
      typ: "JWT",
    },
    {
      iss: serviceAccountKey.client_email,
      scope: scopes.join(" "),
      aud: tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    },
    serviceAccountKey.private_key,
  );
  const response = await fetch(tokenUri, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    throw new GcpLoggingApiError(
      `Google OAuth token exchange failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
      response.status,
    );
  }

  if (!body || typeof body !== "object" || !("access_token" in body) || typeof body.access_token !== "string") {
    throw new GcpLoggingApiError("Google OAuth token exchange did not return an access_token.");
  }

  return body.access_token;
}

function signJwt(header: Record<string, unknown>, payload: Record<string, unknown>, privateKey: string) {
  const signingInput = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
  const signature = createSign("RSA-SHA256").update(signingInput).sign(privateKey, "base64url");

  return `${signingInput}.${signature}`;
}

function base64UrlJson(value: Record<string, unknown>) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function buildLogFilter(input: GcpLoggingListEntriesInput) {
  const parts: string[] = [];

  if (input.filter?.trim()) {
    if (input.filter.length > 20_000) throw new Error("GCP Logging filter cannot exceed 20000 characters.");
    parts.push(`(${input.filter})`);
  }
  if (input.startTime) parts.push(`timestamp >= ${quoteLoggingValue(input.startTime)}`);
  if (input.endTime) parts.push(`timestamp <= ${quoteLoggingValue(input.endTime)}`);
  if (input.minSeverity) parts.push(`severity >= ${quoteLoggingValue(input.minSeverity)}`);

  return parts.join(" AND ") || undefined;
}

function quoteLoggingValue(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function encodeResourcePath(value: string) {
  return value.split("/").map((segment) => encodeURIComponent(segment)).join("/");
}

function appendQueryParams(searchParams: URLSearchParams, params?: Record<string, QueryValue>) {
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) searchParams.append(key, item);
    } else {
      searchParams.set(key, String(value));
    }
  }
}

function removeUndefined(value: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(value).filter(([, nestedValue]) => nestedValue !== undefined));
}
