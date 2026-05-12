export type IntegrationName = "postgres" | "mysql" | "convex" | "posthog" | "redis" | "mongodb" | "sentry" | "railway" | "gcp-logging";

export interface TenantConfig {
  workspaceId: string;
  authSource: "convex" | "env";
  enabledIntegrations: IntegrationName[];
  billing?: {
    accessAllowed: boolean;
    plan: "free" | "premium";
    requestCount: number;
    freeRequestLimit: number;
    remainingFreeRequests: number;
    message?: string;
  };
  limits: {
    queryMaxLimit: number;
    queryTimeoutMs: number;
  };
}

export function getEnvTenantConfig(): TenantConfig {
  return {
    workspaceId: getWorkspaceIdPlaceholder(),
    authSource: "env",
    enabledIntegrations: ["postgres", "mysql", "convex", "posthog", "redis", "mongodb", "sentry", "railway", "gcp-logging"],
    limits: {
      queryMaxLimit: readPositiveIntegerEnv("QUERY_MAX_LIMIT", 10_000),
      queryTimeoutMs: readPositiveIntegerEnv("QUERY_TIMEOUT_MS", 30_000),
    },
  };
}

export function getWorkspaceIdPlaceholder() {
  return process.env.WORKSPACE_ID?.trim() || "v1-env";
}

function readPositiveIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
