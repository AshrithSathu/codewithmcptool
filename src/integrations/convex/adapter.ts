import { ConvexHttpClient } from "convex/browser";
import { version as convexVersion } from "convex";
import { anyApi } from "convex/server";
import { isConvexAdminConfigured, isConvexConfigured, type ConvexConfig } from "./config.js";

type ConvexAdminClient = ConvexHttpClient & {
  setAdminAuth(token: string): void;
  function(functionName: string, componentPath: string | undefined, args: unknown): Promise<unknown>;
};

export function createConvexClient(config: ConvexConfig, authToken?: string) {
  if (!isConvexConfigured(config)) {
    throw new Error("Convex is not configured. Set CONVEX_URL.");
  }

  const token = authToken?.trim() || (config.adminKey ? undefined : config.defaultAuthToken);

  const client = new ConvexHttpClient(config.deploymentUrl, {
    logger: false,
    auth: token,
  }) as ConvexAdminClient;

  if (!authToken && config.adminKey) {
    client.setAdminAuth(config.adminKey);
  }

  return client;
}

export function createConvexAdminClient(config: ConvexConfig) {
  assertConvexAdminConfigured(config);

  const client = new ConvexHttpClient(config.deploymentUrl, { logger: false }) as ConvexAdminClient;
  client.setAdminAuth(config.adminKey as string);

  return client;
}

export async function runConvexSystemQuery(
  config: ConvexConfig,
  functionName: string,
  args: Record<string, unknown>,
  componentPath?: string,
) {
  const client = createConvexAdminClient(config);
  return client.function(functionName, componentPath, args);
}

export async function fetchConvexDeployment(
  config: ConvexConfig,
  resource: string,
  init: RequestInit = {},
) {
  assertConvexAdminConfigured(config);

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Convex ${config.adminKey}`);

  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!headers.has("Convex-Client")) {
    headers.set("Convex-Client", `npm-cli-${convexVersion}`);
  }

  const response = await fetch(new URL(resource, config.deploymentUrl), {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw new Error(`Convex deployment request failed with ${response.status}: ${await response.text()}`);
  }

  return response;
}

export function assertConvexAdminConfigured(config: ConvexConfig) {
  if (!config.deploymentUrl) {
    throw new Error("Convex is not configured. Set CONVEX_URL.");
  }

  if (!config.adminKey) {
    throw new Error("Convex admin read tools require CONVEX_ADMIN_KEY or CONVEX_DEPLOY_KEY.");
  }
}

export function hasConvexAdminReadAccess(config: ConvexConfig) {
  return isConvexAdminConfigured(config);
}

export function getConvexFunctionRef(functionName: string) {
  const [modulePath, exportName = "default"] = functionName.split(":");

  if (!modulePath) {
    throw new Error("Convex functionName must include a module path.");
  }

  let ref: Record<string, unknown> = anyApi as Record<string, unknown>;

  for (const segment of modulePath.split("/")) {
    if (!segment) {
      throw new Error(`Invalid Convex module path: ${modulePath}`);
    }

    ref = ref[segment] as Record<string, unknown>;
  }

  const fn = ref[exportName];

  if (!fn) {
    throw new Error(`Convex function not found: ${functionName}`);
  }

  return fn;
}
