import { getQueryTimeoutMs } from "../../security/limits.js";
import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

export interface SentryConfig {
  apiBase: string;
  token: string;
  organizationSlug?: string;
  regionUrl?: string;
  maxResults: number;
  timeoutMs: number;
}

export function loadSentryConfig(): SentryConfig {
  return {
    apiBase: normalizeApiBase(
      process.env.SENTRY_API_BASE?.trim() || process.env.SENTRY_HOST?.trim() || "https://sentry.io",
    ),
    token:
      process.env.SENTRY_ACCESS_TOKEN?.trim() ||
      process.env.SENTRY_AUTH_TOKEN?.trim() ||
      process.env.SENTRY_TOKEN?.trim() ||
      "",
    organizationSlug:
      process.env.SENTRY_ORGANIZATION_SLUG?.trim() || process.env.SENTRY_ORGANIZATION?.trim() || undefined,
    regionUrl: normalizeOptionalApiBase(process.env.SENTRY_REGION_URL?.trim()),
    maxResults: readPositiveIntegerEnv("SENTRY_MAX_RESULTS", 25, 100),
    timeoutMs: readPositiveIntegerEnv("SENTRY_TIMEOUT_MS", getQueryTimeoutMs(), 60_000),
  };
}

export function loadSentryConfigFromHeaders(headers: HeaderRecord | undefined): SentryConfig {
  const envConfig = loadSentryConfig();

  return {
    apiBase: normalizeApiBase(
      getHeader(headers, "x-sentry-api-base") || getHeader(headers, "x-sentry-host") || envConfig.apiBase,
    ),
    token:
      getHeader(headers, "x-sentry-access-token") ||
      getHeader(headers, "x-sentry-auth-token") ||
      getHeader(headers, "x-sentry-token") ||
      envConfig.token,
    organizationSlug:
      getHeader(headers, "x-sentry-organization-slug") ||
      getHeader(headers, "x-sentry-organization") ||
      envConfig.organizationSlug,
    regionUrl: normalizeOptionalApiBase(getHeader(headers, "x-sentry-region-url") ?? envConfig.regionUrl),
    maxResults: readHeaderInteger(headers, "x-sentry-max-results", envConfig.maxResults, 100),
    timeoutMs: readHeaderInteger(headers, "x-sentry-timeout-ms", envConfig.timeoutMs, 60_000),
  };
}

export function isSentryConfigured(config: SentryConfig) {
  return Boolean(config.apiBase && config.token);
}

function normalizeApiBase(value: string) {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const url = new URL(withProtocol);

  return url.origin.replace(/\/+$/, "");
}

function normalizeOptionalApiBase(value: string | undefined) {
  return value ? normalizeApiBase(value) : undefined;
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;
}
