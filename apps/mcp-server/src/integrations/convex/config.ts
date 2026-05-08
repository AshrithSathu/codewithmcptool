import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

export interface ConvexConfig {
  deploymentUrl: string;
  defaultAuthToken?: string;
  adminKey?: string;
  healthFunctionName: string;
  maxPageSize: number;
}

export function loadConvexConfig(): ConvexConfig {
  return {
    deploymentUrl: process.env.CONVEX_URL?.trim() ?? "",
    defaultAuthToken: process.env.CONVEX_AUTH_TOKEN?.trim() || undefined,
    adminKey: process.env.CONVEX_ADMIN_KEY?.trim() || process.env.CONVEX_DEPLOY_KEY?.trim() || undefined,
    healthFunctionName: process.env.CONVEX_HEALTH_FUNCTION?.trim() || "health:check",
    maxPageSize: readPositiveIntegerEnv("CONVEX_MAX_PAGE_SIZE", 100, 1_000),
  };
}

export function loadConvexConfigFromHeaders(headers: HeaderRecord | undefined): ConvexConfig {
  const envConfig = loadConvexConfig();

  return {
    deploymentUrl: getHeader(headers, "x-convex-url") ?? envConfig.deploymentUrl,
    defaultAuthToken: getHeader(headers, "x-convex-auth-token") ?? envConfig.defaultAuthToken,
    adminKey:
      getHeader(headers, "x-convex-admin-key") ||
      getHeader(headers, "x-convex-deploy-key") ||
      envConfig.adminKey,
    healthFunctionName: getHeader(headers, "x-convex-health-function") ?? envConfig.healthFunctionName,
    maxPageSize: readHeaderInteger(headers, "x-convex-max-page-size", envConfig.maxPageSize, 1_000),
  };
}

export function isConvexConfigured(config: ConvexConfig) {
  return Boolean(config.deploymentUrl);
}

export function isConvexAdminConfigured(config: ConvexConfig) {
  return Boolean(config.deploymentUrl && config.adminKey);
}

function readPositiveIntegerEnv(name: string, fallback: number, max: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);

  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }

  return Math.min(value, max);
}
