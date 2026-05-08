import { afterEach, describe, expect, test, vi } from "vitest";
import { createRailwayAdapter, redactRailwayVariables } from "../src/integrations/railway/adapter.js";
import { loadRailwayConfigFromHeaders } from "../src/integrations/railway/config.js";
import type { RailwayConfig } from "../src/integrations/railway/config.js";

const fetchMock = vi.fn();

globalThis.fetch = fetchMock;

function createConfig(overrides: Partial<RailwayConfig> = {}): RailwayConfig {
  return {
    apiBase: "https://backboard.railway.com/graphql/v2",
    token: "railway_test_token",
    tokenType: "bearer",
    maxResults: 25,
    logLimit: 100,
    timeoutMs: 1_000,
    ...overrides,
  };
}

function mockGraphql(data: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ data }), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

function lastFetchCall() {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");

  return {
    url: String(call[0]),
    init: call[1] as RequestInit,
    body: JSON.parse(String((call[1] as RequestInit).body)) as { query: string },
  };
}

describe("railway adapter", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  test("uses bearer auth and workspace-scoped project listing", async () => {
    mockGraphql({
      projects: {
        edges: [{ node: { id: "project_1", name: "App" } }, { node: { id: "project_2", name: "Worker" } }],
      },
    });

    const result = await createRailwayAdapter(createConfig()).listProjects({ workspaceId: "workspace_1", limit: 1 });

    expect(result).toEqual({ edges: [{ node: { id: "project_1", name: "App" } }] });

    const { url, init, body } = lastFetchCall();
    expect(url).toBe("https://backboard.railway.com/graphql/v2");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer railway_test_token");
    expect((init.headers as Record<string, string>)["Project-Access-Token"]).toBeUndefined();
    expect(body.query).toContain('projects(workspaceId: "workspace_1")');
  });

  test("uses project access token auth and resolves project token scope", async () => {
    mockGraphql({ projectToken: { projectId: "project_1", environmentId: "env_1" } });
    mockGraphql({ project: { id: "project_1", name: "App" } });

    const result = await createRailwayAdapter(createConfig({ tokenType: "project" })).getProject({});

    expect(result).toEqual({ id: "project_1", name: "App" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const firstCall = fetchMock.mock.calls[0][1] as RequestInit;
    expect((firstCall.headers as Record<string, string>)["Project-Access-Token"]).toBe("railway_test_token");
    expect((firstCall.headers as Record<string, string>).Authorization).toBeUndefined();

    const { body } = lastFetchCall();
    expect(body.query).toContain('project(id: "project_1")');
  });

  test("builds documented deployment list input", async () => {
    mockGraphql({ deployments: { edges: [] } });

    await createRailwayAdapter(
      createConfig({ projectId: "project_1", environmentId: "env_1", serviceId: "service_1" }),
    ).listDeployments({ limit: 3, successfulOnly: true });

    const { body } = lastFetchCall();
    expect(body.query).toContain('projectId: "project_1"');
    expect(body.query).toContain('serviceId: "service_1"');
    expect(body.query).toContain('environmentId: "env_1"');
    expect(body.query).toContain("status: { successfulOnly: true }");
    expect(body.query).toContain("first: 3");
  });

  test("does not let generated project token placeholders override bearer tokens", () => {
    const config = loadRailwayConfigFromHeaders({
      "x-railway-token": "railway_real_token",
      "x-railway-project-token": "project-token",
    });

    expect(config.token).toBe("railway_real_token");
    expect(config.tokenType).toBe("bearer");
  });

  test("returns a clear token-info path for bearer tokens without workspace id", async () => {
    const result = await createRailwayAdapter(createConfig()).getTokenInfo();

    expect(result).toEqual({
      tokenType: "bearer",
      scope: "unknown",
      message: "Account and OAuth tokens can be validated with railway_whoami. Workspace tokens require X-Railway-Workspace-Id because Railway does not expose the workspace ID from the token alone.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("redacts Railway variable values", async () => {
    expect(
      redactRailwayVariables({
        DATABASE_URL: "postgres://user:secret@example.com/db",
        NODE_ENV: "production",
        nested: { API_KEY: "secret" },
      }),
    ).toEqual({
      DATABASE_URL: "[REDACTED]",
      NODE_ENV: "[REDACTED]",
      nested: { API_KEY: "[REDACTED]" },
    });
  });
});
