import { timingSafeEqual } from "node:crypto";
import { getEnvTenantConfig, type TenantConfig } from "./tenant-config.js";

export interface TenantResolver {
  resolve(token: string): Promise<TenantConfig | null>;
}

export function createTenantResolver(): TenantResolver {
  return {
    async resolve(token: string) {
      const expectedToken = process.env.MCP_TOKEN?.trim();

      if (!expectedToken || !safeTokenEqual(token, expectedToken)) {
        return null;
      }

      return getEnvTenantConfig();
    },
  };
}

function safeTokenEqual(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(actualBuffer, expectedBuffer);
}
