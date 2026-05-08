import { getQueryTimeoutMs } from "../../security/limits.js";
import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

const DEFAULT_GCP_LOGGING_API_BASE = "https://logging.googleapis.com";
const DEFAULT_GCP_LOGGING_SCOPE = "https://www.googleapis.com/auth/logging.read";

export interface GcpLoggingServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
  project_id?: string;
}

export interface GcpLoggingConfig {
  apiBase: string;
  projectId?: string;
  location: string;
  accessToken?: string;
  serviceAccountKey?: GcpLoggingServiceAccountKey;
  scopes: string[];
  maxResults: number;
  timeoutMs: number;
}

export function loadGcpLoggingConfig(): GcpLoggingConfig {
  const serviceAccountKey = readServiceAccountKeyFromEnv();

  return {
    apiBase: normalizeApiBase(process.env.GCP_LOGGING_API_BASE?.trim() || DEFAULT_GCP_LOGGING_API_BASE),
    projectId:
      process.env.GCP_LOGGING_PROJECT_ID?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      process.env.GCP_PROJECT?.trim() ||
      process.env.GCLOUD_PROJECT?.trim() ||
      serviceAccountKey?.project_id,
    location: process.env.GCP_LOGGING_LOCATION?.trim() || "global",
    accessToken:
      normalizeSecret(process.env.GCP_LOGGING_ACCESS_TOKEN?.trim()) ||
      normalizeSecret(process.env.GOOGLE_CLOUD_ACCESS_TOKEN?.trim()),
    serviceAccountKey,
    scopes: parseScopes(process.env.GCP_LOGGING_SCOPES, [DEFAULT_GCP_LOGGING_SCOPE]),
    maxResults: readPositiveIntegerEnv("GCP_LOGGING_MAX_RESULTS", 50, 1_000),
    timeoutMs: readPositiveIntegerEnv("GCP_LOGGING_TIMEOUT_MS", getQueryTimeoutMs(), 60_000),
  };
}

export function loadGcpLoggingConfigFromHeaders(headers: HeaderRecord | undefined): GcpLoggingConfig {
  const envConfig = loadGcpLoggingConfig();
  const serviceAccountKey = readServiceAccountKeyFromHeaders(headers) ?? envConfig.serviceAccountKey;

  return {
    apiBase: normalizeApiBase(
      getHeader(headers, "x-gcp-logging-api-base") ||
        getHeader(headers, "x-google-cloud-logging-api-base") ||
        envConfig.apiBase,
    ),
    projectId:
      getHeader(headers, "x-gcp-logging-project-id") ||
      getHeader(headers, "x-gcp-project-id") ||
      getHeader(headers, "x-google-cloud-project") ||
      envConfig.projectId ||
      serviceAccountKey?.project_id,
    location:
      getHeader(headers, "x-gcp-logging-location") ||
      getHeader(headers, "x-google-cloud-logging-location") ||
      envConfig.location,
    accessToken:
      normalizeSecret(getHeader(headers, "x-gcp-logging-access-token")) ||
      normalizeSecret(getHeader(headers, "x-gcp-access-token")) ||
      normalizeSecret(getHeader(headers, "x-google-cloud-access-token")) ||
      envConfig.accessToken,
    serviceAccountKey,
    scopes: parseScopes(getHeader(headers, "x-gcp-logging-scopes"), envConfig.scopes),
    maxResults: readHeaderInteger(headers, "x-gcp-logging-max-results", envConfig.maxResults, 1_000),
    timeoutMs: readHeaderInteger(headers, "x-gcp-logging-timeout-ms", envConfig.timeoutMs, 60_000),
  };
}

export function isGcpLoggingConfigured(config: GcpLoggingConfig) {
  return Boolean(config.apiBase && config.projectId && (config.accessToken || config.serviceAccountKey));
}

function readServiceAccountKeyFromEnv() {
  return parseServiceAccountKey(
    process.env.GCP_LOGGING_SERVICE_ACCOUNT_KEY?.trim() || process.env.GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY?.trim(),
  ) ?? parseServiceAccountKeyBase64(
    process.env.GCP_LOGGING_SERVICE_ACCOUNT_KEY_BASE64?.trim() || process.env.GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY_BASE64?.trim(),
  );
}

function readServiceAccountKeyFromHeaders(headers: HeaderRecord | undefined) {
  return parseServiceAccountKey(
    getHeader(headers, "x-gcp-logging-service-account-key") ||
      getHeader(headers, "x-gcp-service-account-key") ||
      getHeader(headers, "x-google-cloud-service-account-key"),
  ) ?? parseServiceAccountKeyBase64(
    getHeader(headers, "x-gcp-logging-service-account-key-base64") ||
      getHeader(headers, "x-gcp-service-account-key-base64") ||
      getHeader(headers, "x-google-cloud-service-account-key-base64"),
  );
}

function parseServiceAccountKey(value: string | undefined): GcpLoggingServiceAccountKey | undefined {
  const normalized = normalizeSecret(value);
  if (!normalized) return undefined;

  const parsed = JSON.parse(normalized) as Partial<GcpLoggingServiceAccountKey>;
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("GCP service account key must include client_email and private_key.");
  }

  return {
    client_email: parsed.client_email,
    private_key: parsed.private_key.replace(/\\n/g, "\n"),
    token_uri: parsed.token_uri,
    project_id: parsed.project_id,
  };
}

function parseServiceAccountKeyBase64(value: string | undefined) {
  const normalized = normalizeSecret(value);
  if (!normalized) return undefined;

  return parseServiceAccountKey(Buffer.from(normalized, "base64").toString("utf8"));
}

function normalizeApiBase(value: string) {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const url = new URL(withProtocol);

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("GCP Logging API base must use http or https.");
  }

  url.pathname = "";
  url.hash = "";
  url.search = "";

  return url.origin;
}

function parseScopes(value: string | undefined, fallback: string[]) {
  const scopes = value?.split(/[\s,]+/).map((scope) => scope.trim()).filter(Boolean);
  return scopes && scopes.length > 0 ? scopes : fallback;
}

function normalizeSecret(value: string | undefined) {
  if (!value || value === "ya29..." || value === "access-token" || value === "base64-service-account-json" || value === "service-account-json") {
    return undefined;
  }

  return value;
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;
}
