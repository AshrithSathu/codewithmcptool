import { describe, expect, test } from "vitest";
import { resolveRequestIntegrationNames } from "../src/tenants/request-integrations.js";
import type { TenantConfig } from "../src/tenants/tenant-config.js";

const tenantConfig: TenantConfig = {
  workspaceId: "test",
  enabledIntegrations: ["postgres", "mysql", "convex", "posthog", "redis", "mongodb", "datafast", "sentry"],
  limits: {
    queryMaxLimit: 100,
    queryTimeoutMs: 1_000,
  },
};

describe("resolveRequestIntegrationNames", () => {
  test("enables integrations configured through headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-posthog-project-id": "123",
          "x-posthog-personal-api-key": "phx_test",
          "x-postgres-url": "postgres://readonly:password@example.com/db",
        },
        tenantConfig,
      ),
    ).toEqual(["postgres", "posthog"]);
  });

  test("honors explicit integration selection", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "posthog",
          "x-posthog-project-id": "123",
          "x-posthog-personal-api-key": "phx_test",
          "x-postgres-url": "postgres://readonly:password@example.com/db",
        },
        tenantConfig,
      ),
    ).toEqual(["posthog"]);
  });

  test("does not enable missing credentials", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "posthog,postgres",
          "x-posthog-project-id": "123",
        },
        tenantConfig,
      ),
    ).toEqual([]);
  });

  test("enables redis from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "redis",
          "x-redis-url": "redis://readonly:password@example.com:6379/0",
        },
        tenantConfig,
      ),
    ).toEqual(["redis"]);
  });

  test("enables mongodb from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "mongodb",
          "x-mongodb-uri": "mongodb+srv://readonly:password@example.mongodb.net/app",
          "x-mongodb-database": "app",
        },
        tenantConfig,
      ),
    ).toEqual(["mongodb"]);
  });

  test("enables datafast from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "datafast",
          "x-datafast-token": "dft_test",
          "x-datafast-website-id": "website_123",
        },
        tenantConfig,
      ),
    ).toEqual(["datafast"]);
  });

  test("enables sentry from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "sentry",
          "x-sentry-access-token": "sntrys_test",
          "x-sentry-organization": "acme",
        },
        tenantConfig,
      ),
    ).toEqual(["sentry"]);
  });
});
