import { getQueryTimeoutMs } from "../../security/limits.js";
import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

export interface DatafastConfig {
  apiBase: string;
  token: string;
  websiteId?: string;
  maxResults: number;
  timeoutMs: number;
}

export function loadDatafastConfig(): DatafastConfig {
  return {
    apiBase: normalizeApiBase(process.env.DATAFAST_API_BASE?.trim() || "https://datafa.st"),
    token:
      process.env.DATAFAST_SITE_KEY?.trim() ||
      process.env.DATAFAST_TOKEN?.trim() ||
      process.env.DATAFAST_API_KEY?.trim() ||
      "",
    websiteId: process.env.DATAFAST_WEBSITE_ID?.trim() || undefined,
    maxResults: readPositiveIntegerEnv("DATAFAST_MAX_RESULTS", 100, 250),
    timeoutMs: readPositiveIntegerEnv("DATAFAST_TIMEOUT_MS", getQueryTimeoutMs(), 60_000),
  };
}

export function loadDatafastConfigFromHeaders(headers: HeaderRecord | undefined): DatafastConfig {
  const envConfig = loadDatafastConfig();

  return {
    apiBase: normalizeApiBase(getHeader(headers, "x-datafast-api-base") || envConfig.apiBase),
    token:
      getHeader(headers, "x-datafast-site-key") ||
      getHeader(headers, "x-datafast-token") ||
      getHeader(headers, "x-datafast-api-key") ||
      envConfig.token,
    websiteId: getHeader(headers, "x-datafast-website-id") ?? envConfig.websiteId,
    maxResults: readHeaderInteger(headers, "x-datafast-max-results", envConfig.maxResults, 250),
    timeoutMs: readHeaderInteger(headers, "x-datafast-timeout-ms", envConfig.timeoutMs, 60_000),
  };
}

export function isDatafastConfigured(config: DatafastConfig) {
  return Boolean(config.apiBase && config.token);
}

function normalizeApiBase(value: string) {
  return value.replace(/\/+$/, "");
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;
}
