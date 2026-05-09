import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import type { ServerNotification, ServerRequest } from "@modelcontextprotocol/sdk/types.js";
import type { TenantConfig, IntegrationName } from "../tenants/tenant-config.js";

export type McpToolExtra = RequestHandlerExtra<ServerRequest, ServerNotification>;
export type HeaderRecord = Record<string, string | string[] | undefined>;

export interface McpRequestContext {
  requestId: string;
  tenantConfig: TenantConfig;
  enabledIntegrations: IntegrationName[];
}

const requestContextStorage = new AsyncLocalStorage<McpRequestContext>();

export function runWithMcpRequestContext<T>(context: McpRequestContext, callback: () => T): T {
  return requestContextStorage.run(context, callback);
}

export function getMcpRequestContext() {
  return requestContextStorage.getStore();
}

export function getToolRequestHeaders(extra: McpToolExtra | undefined): HeaderRecord {
  return extra?.requestInfo?.headers ?? {};
}

export function getHeader(headers: HeaderRecord | undefined, name: string) {
  if (!headers) return undefined;

  const requestedName = name.toLowerCase();

  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== requestedName) continue;

    const firstValue = Array.isArray(value) ? value[0] : value;
    const trimmedValue = firstValue?.trim();

    return trimmedValue || undefined;
  }

  return undefined;
}

export function readHeaderInteger(
  headers: HeaderRecord | undefined,
  name: string,
  fallback: number,
  max?: number,
) {
  const value = Number.parseInt(getHeader(headers, name) ?? "", 10);
  const normalizedValue = Number.isFinite(value) && value > 0 ? value : fallback;

  return max ? Math.min(normalizedValue, max) : normalizedValue;
}

export function readHeaderBoolean(headers: HeaderRecord | undefined, name: string, fallback: boolean) {
  const value = getHeader(headers, name)?.toLowerCase();

  if (value === "true" || value === "1" || value === "yes") return true;
  if (value === "false" || value === "0" || value === "no") return false;

  return fallback;
}
