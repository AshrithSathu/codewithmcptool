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
