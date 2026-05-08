import { isConvexConfigured, loadConvexConfigFromHeaders } from "../integrations/convex/config.js";
import { isMysqlConfigured, loadMysqlConfigFromHeaders } from "../integrations/mysql/config.js";
import { isMongodbConfigured, loadMongodbConfigFromHeaders } from "../integrations/mongodb/config.js";
import { isPostgresConfigured, loadPostgresConfigFromHeaders } from "../integrations/postgres/config.js";
import { isPosthogConfigured, loadPosthogConfigFromHeaders } from "../integrations/posthog/config.js";
import { isRailwayConfigured, loadRailwayConfigFromHeaders } from "../integrations/railway/config.js";
import { isRedisConfigured, loadRedisConfigFromHeaders } from "../integrations/redis/config.js";
import { isSentryConfigured, loadSentryConfigFromHeaders } from "../integrations/sentry/config.js";
import { isGcpLoggingConfigured, loadGcpLoggingConfigFromHeaders } from "../integrations/gcp-logging/config.js";
import { getHeader, type HeaderRecord } from "../server/request-context.js";
import type { IntegrationName, TenantConfig } from "./tenant-config.js";

const integrationNames: IntegrationName[] = ["postgres", "mysql", "convex", "posthog", "redis", "mongodb", "sentry", "railway", "gcp-logging"];

export function resolveRequestIntegrationNames(
  headers: HeaderRecord | undefined,
  tenantConfig: TenantConfig,
): IntegrationName[] {
  const requestedIntegrations = parseRequestedIntegrations(getHeader(headers, "x-mcp-integrations"));
  const tenantAllowed = new Set(tenantConfig.enabledIntegrations);
  const configured = new Set(getConfiguredIntegrationNames(headers));

  return integrationNames.filter((name) => {
    if (!tenantAllowed.has(name)) return false;
    if (!configured.has(name)) return false;
    if (requestedIntegrations && !requestedIntegrations.has(name)) return false;

    return true;
  });
}

export function requestIntegrationCacheKey(integrationNamesForRequest: IntegrationName[]) {
  return [...integrationNamesForRequest].sort().join(",") || "none";
}

function getConfiguredIntegrationNames(headers: HeaderRecord | undefined): IntegrationName[] {
  return integrationNames.filter((name) => {
    switch (name) {
      case "postgres":
        return isPostgresConfigured(loadPostgresConfigFromHeaders(headers));
      case "mysql":
        return isMysqlConfigured(loadMysqlConfigFromHeaders(headers));
      case "convex":
        return isConvexConfigured(loadConvexConfigFromHeaders(headers));
      case "posthog":
        return isPosthogConfigured(loadPosthogConfigFromHeaders(headers));
      case "redis":
        return isRedisConfigured(loadRedisConfigFromHeaders(headers));
      case "mongodb":
        return isMongodbConfigured(loadMongodbConfigFromHeaders(headers));
      case "sentry":
        return isSentryConfigured(loadSentryConfigFromHeaders(headers));
      case "railway":
        return isRailwayConfigured(loadRailwayConfigFromHeaders(headers));
      case "gcp-logging":
        return isGcpLoggingConfigured(loadGcpLoggingConfigFromHeaders(headers));
    }
  });
}

function parseRequestedIntegrations(value: string | undefined) {
  if (!value) return null;

  const parsed = value
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name): name is IntegrationName => isIntegrationName(name));

  return new Set(parsed);
}

function isIntegrationName(value: string): value is IntegrationName {
  return integrationNames.includes(value as IntegrationName);
}
