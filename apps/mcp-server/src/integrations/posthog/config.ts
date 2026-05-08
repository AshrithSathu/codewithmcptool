import { getQueryTimeoutMs } from "../../security/limits.js";
import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

export interface PosthogConfig {
  host: string;
  projectId: string;
  personalApiKey: string;
  queryMaxLimit: number;
  timeoutMs: number;
}

export function loadPosthogConfig(): PosthogConfig {
  return {
    host: normalizeHost(process.env.POSTHOG_HOST?.trim() || "https://us.posthog.com"),
    projectId: process.env.POSTHOG_PROJECT_ID?.trim() ?? "",
    personalApiKey:
      process.env.POSTHOG_PERSONAL_API_KEY?.trim() || process.env.POSTHOG_API_KEY?.trim() || "",
    queryMaxLimit: readPositiveIntegerEnv("POSTHOG_QUERY_MAX_LIMIT", 1_000, 50_000),
    timeoutMs: readPositiveIntegerEnv("POSTHOG_TIMEOUT_MS", getQueryTimeoutMs(), 60_000),
  };
}

export function loadPosthogConfigFromHeaders(headers: HeaderRecord | undefined): PosthogConfig {
  const envConfig = loadPosthogConfig();

  return {
    host: normalizeHost(getHeader(headers, "x-posthog-host") || envConfig.host),
    projectId: getHeader(headers, "x-posthog-project-id") ?? envConfig.projectId,
    personalApiKey:
      getHeader(headers, "x-posthog-personal-api-key") ||
      getHeader(headers, "x-posthog-api-key") ||
      envConfig.personalApiKey,
    queryMaxLimit: readHeaderInteger(headers, "x-posthog-query-max-limit", envConfig.queryMaxLimit, 50_000),
    timeoutMs: readHeaderInteger(headers, "x-posthog-timeout-ms", envConfig.timeoutMs, 60_000),
  };
}

export function isPosthogConfigured(config: PosthogConfig) {
  return Boolean(config.host && config.projectId && config.personalApiKey);
}

function normalizeHost(host: string) {
  return host.replace(/\/+$/, "");
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);

  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }

  return Math.min(value, max);
}
