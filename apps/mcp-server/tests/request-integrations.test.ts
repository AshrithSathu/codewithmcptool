import { describe, expect, test } from "vitest";
import { resolveRequestIntegrationNames } from "../src/tenants/request-integrations.js";
import type { TenantConfig } from "../src/tenants/tenant-config.js";

const tenantConfig: TenantConfig = {
  workspaceId: "test",
  authSource: "env",
  enabledIntegrations: ["postgres", "mysql", "convex", "posthog", "redis", "mongodb", "sentry", "railway", "gcp-logging"],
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

  test("enables railway from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "railway",
          "x-railway-token": "railway_test_token",
          "x-railway-project-id": "project_123",
        },
        tenantConfig,
      ),
    ).toEqual(["railway"]);
  });

  test("enables railway from project token header", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "railway",
          "x-railway-project-token": "project_token",
        },
        tenantConfig,
      ),
    ).toEqual(["railway"]);
  });

  test("enables gcp logging from request headers", () => {
    expect(
      resolveRequestIntegrationNames(
        {
          "x-mcp-integrations": "gcp-logging",
          "x-gcp-project-id": "my-project",
          "x-gcp-access-token": "ya29.real_token",
        },
        tenantConfig,
      ),
    ).toEqual(["gcp-logging"]);
  });
});
