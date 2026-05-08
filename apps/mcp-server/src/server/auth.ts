import type { MiddlewareHandler } from "hono";
import { createTenantResolver } from "../tenants/tenant-resolver.js";
import type { TenantConfig } from "../tenants/tenant-config.js";

export interface AuthVariables {
  tenantConfig: TenantConfig;
}

export function bearerTokenAuth(): MiddlewareHandler<{ Variables: AuthVariables }> {
  const tenantResolver = createTenantResolver();

  return async (c, next) => {
    const token = parseBearerToken(c.req.header("Authorization"));

    if (!token) {
      return c.json({ ok: false, error: "Unauthorized" }, 401);
    }

    const tenantConfig = await tenantResolver.resolve(token);

    if (!tenantConfig) {
      return c.json({ ok: false, error: "Unauthorized" }, 401);
    }

    c.set("tenantConfig", tenantConfig);
    await next();
  };
}

function parseBearerToken(header: string | undefined) {
  if (!header) return null;

  const [scheme, token] = header.trim().split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;

  return token;
}
