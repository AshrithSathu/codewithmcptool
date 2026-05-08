import { getQueryTimeoutMs } from "../../security/limits.js";
import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

const DEFAULT_RAILWAY_API_BASE = "https://backboard.railway.com/graphql/v2";

export interface RailwayConfig {
  apiBase: string;
  token: string;
  tokenType: "bearer" | "project";
  workspaceId?: string;
  projectId?: string;
  environmentId?: string;
  serviceId?: string;
  maxResults: number;
  logLimit: number;
  timeoutMs: number;
}

export function loadRailwayConfig(): RailwayConfig {
  const projectToken = process.env.RAILWAY_PROJECT_TOKEN?.trim();
  const bearerToken = process.env.RAILWAY_TOKEN?.trim() || process.env.RAILWAY_API_TOKEN?.trim();

  return {
    apiBase: normalizeApiBase(process.env.RAILWAY_API_BASE?.trim() || DEFAULT_RAILWAY_API_BASE),
    token: projectToken || bearerToken || "",
    tokenType: projectToken ? "project" : "bearer",
    workspaceId: process.env.RAILWAY_WORKSPACE_ID?.trim() || undefined,
    projectId: process.env.RAILWAY_PROJECT_ID?.trim() || undefined,
    environmentId: process.env.RAILWAY_ENVIRONMENT_ID?.trim() || undefined,
    serviceId: process.env.RAILWAY_SERVICE_ID?.trim() || undefined,
    maxResults: readPositiveIntegerEnv("RAILWAY_MAX_RESULTS", 25, 100),
    logLimit: readPositiveIntegerEnv("RAILWAY_LOG_LIMIT", 100, 1_000),
    timeoutMs: readPositiveIntegerEnv("RAILWAY_TIMEOUT_MS", getQueryTimeoutMs(), 60_000),
  };
}

export function loadRailwayConfigFromHeaders(headers: HeaderRecord | undefined): RailwayConfig {
  const envConfig = loadRailwayConfig();
  const projectToken = normalizeHeaderToken(getHeader(headers, "x-railway-project-token"));
  const genericToken = normalizeHeaderToken(getHeader(headers, "x-railway-token")) || normalizeHeaderToken(getHeader(headers, "x-railway-api-token"));
  const tokenTypeHeader = getHeader(headers, "x-railway-token-type")?.toLowerCase();

  return {
    apiBase: normalizeApiBase(getHeader(headers, "x-railway-api-base") || envConfig.apiBase),
    token: projectToken || genericToken || envConfig.token,
    tokenType: projectToken || tokenTypeHeader === "project" ? "project" : genericToken ? "bearer" : envConfig.tokenType,
    workspaceId: getHeader(headers, "x-railway-workspace-id") || envConfig.workspaceId,
    projectId: getHeader(headers, "x-railway-project-id") || envConfig.projectId,
    environmentId: getHeader(headers, "x-railway-environment-id") || envConfig.environmentId,
    serviceId: getHeader(headers, "x-railway-service-id") || envConfig.serviceId,
    maxResults: readHeaderInteger(headers, "x-railway-max-results", envConfig.maxResults, 100),
    logLimit: readHeaderInteger(headers, "x-railway-log-limit", envConfig.logLimit, 1_000),
    timeoutMs: readHeaderInteger(headers, "x-railway-timeout-ms", envConfig.timeoutMs, 60_000),
  };
}

export function isRailwayConfigured(config: RailwayConfig) {
  return Boolean(config.apiBase && config.token);
}

function normalizeApiBase(value: string) {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const url = new URL(withProtocol);

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Railway API base must use http or https.");
  }

  if (url.pathname === "/" || url.pathname === "") {
    url.pathname = "/graphql/v2";
  }

  url.hash = "";
  url.search = "";

  return url.toString().replace(/\/+$/, "");
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;
}

function normalizeHeaderToken(value: string | undefined) {
  if (!value || value === "railway_..." || value === "project-token") {
    return undefined;
  }

  return value;
}
