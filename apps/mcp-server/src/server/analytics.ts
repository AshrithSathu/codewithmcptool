import { PostHog } from "posthog-node";
import type { EventMessage, PostHogOptions } from "posthog-node";
import { redactSecrets } from "../security/redaction.js";
import type { TenantConfig, IntegrationName } from "../tenants/tenant-config.js";
import type { HeaderRecord } from "./request-context.js";
import { getHeader } from "./request-context.js";

type AnalyticsProperties = Record<string, unknown>;

let posthogClient: PostHog | null | undefined;
const identifiedWorkspaceKeys = new Map<string, string>();

export function isMcpAnalyticsEnabled() {
  return Boolean(getMcpAnalyticsToken());
}

export function captureMcpRequestHandled(input: {
  tenantConfig: TenantConfig;
  enabledIntegrations: IntegrationName[];
  method: string;
  status: number;
  durationMs: number;
  cacheHit: boolean;
  headers: HeaderRecord;
}) {
  captureMcpAnalyticsEvent(input.tenantConfig, "mcp request handled", {
    cache_hit: input.cacheHit,
    client_family: classifyMcpClient(input.headers),
    duration_ms: input.durationMs,
    enabled_integration_count: input.enabledIntegrations.length,
    enabled_integrations: input.enabledIntegrations,
    method: input.method,
    status: input.status,
    success: input.status < 400,
  });
}

export function captureMcpToolExecuted(input: {
  tenantConfig: TenantConfig;
  toolName: string;
  integration: string;
  durationMs: number;
  success: boolean;
}) {
  captureMcpAnalyticsEvent(input.tenantConfig, "mcp tool executed", {
    duration_ms: input.durationMs,
    integration: input.integration,
    success: input.success,
    tool_name: input.toolName,
  });
}

export async function flushMcpAnalytics() {
  const client = getPosthogClient();
  if (!client) return;

  try {
    await client.flush();
    client.shutdown(5_000);
  } catch (error) {
    console.error(JSON.stringify({
      event: "mcp_analytics_flush_failed",
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

export function classifyMcpClient(headers: HeaderRecord) {
  const userAgent = getHeader(headers, "user-agent")?.toLowerCase() ?? "";

  if (userAgent.includes("cursor")) return "cursor";
  if (userAgent.includes("claude")) return "claude";
  if (userAgent.includes("codex") || userAgent.includes("openai")) return "codex";
  if (userAgent.includes("opencode")) return "opencode";

  return userAgent ? "other" : "unknown";
}

export function sanitizeMcpAnalyticsProperties(properties: AnalyticsProperties) {
  return redactSecrets(properties) as Record<string | number, unknown>;
}

function captureMcpAnalyticsEvent(
  tenantConfig: TenantConfig,
  event: string,
  properties: AnalyticsProperties,
) {
  const client = getPosthogClient();
  if (!client) return;

  try {
    identifyWorkspace(client, tenantConfig);
    client.capture({
      distinctId: tenantConfig.workspaceId,
      event,
      groups: { workspace: tenantConfig.workspaceId },
      properties: sanitizeMcpAnalyticsProperties({
        ...getBaseWorkspaceProperties(tenantConfig),
        ...properties,
      }),
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: "mcp_analytics_capture_failed",
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

function identifyWorkspace(client: PostHog, tenantConfig: TenantConfig) {
  const properties = sanitizeMcpAnalyticsProperties(getBaseWorkspaceProperties(tenantConfig));
  const cacheKey = JSON.stringify(properties);

  if (identifiedWorkspaceKeys.get(tenantConfig.workspaceId) === cacheKey) return;

  identifiedWorkspaceKeys.set(tenantConfig.workspaceId, cacheKey);
  client.identify({ distinctId: tenantConfig.workspaceId, properties });
  client.groupIdentify({
    groupType: "workspace",
    groupKey: tenantConfig.workspaceId,
    properties,
  });
}

function getBaseWorkspaceProperties(tenantConfig: TenantConfig) {
  return {
    auth_source: tenantConfig.authSource,
    enabled_integration_count: tenantConfig.enabledIntegrations.length,
    enabled_integrations: tenantConfig.enabledIntegrations,
    source: "mcp-server",
    workspace_id: tenantConfig.workspaceId,
  };
}

function getPosthogClient() {
  if (posthogClient !== undefined) return posthogClient;

  const token = getMcpAnalyticsToken();
  if (!token) {
    posthogClient = null;
    return posthogClient;
  }

  posthogClient = new PostHog(token, {
    host: process.env.MCP_ANALYTICS_POSTHOG_HOST?.trim() || "https://us.i.posthog.com",
    flushAt: readPositiveIntegerEnv("MCP_ANALYTICS_POSTHOG_FLUSH_AT", 20),
    flushInterval: readPositiveIntegerEnv("MCP_ANALYTICS_POSTHOG_FLUSH_INTERVAL_MS", 10_000),
    requestTimeout: readPositiveIntegerEnv("MCP_ANALYTICS_POSTHOG_TIMEOUT_MS", 10_000),
    disableGeoip: true,
    preloadFeatureFlags: false,
    disableRemoteConfig: true,
    disableSurveys: true,
    personProfiles: "identified_only",
    before_send: sanitizePosthogEvent,
  } satisfies PostHogOptions);

  return posthogClient;
}

function sanitizePosthogEvent(event: EventMessage | null) {
  if (!event) return null;

  return {
    ...event,
    properties: sanitizeMcpAnalyticsProperties(event.properties ?? {}),
  };
}

function getMcpAnalyticsToken() {
  return process.env.MCP_ANALYTICS_POSTHOG_TOKEN?.trim() || undefined;
}

function readPositiveIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
