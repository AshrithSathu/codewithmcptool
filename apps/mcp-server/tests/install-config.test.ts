import { describe, expect, test } from "vitest";
import {
  buildCursorInstallConfig,
  buildMcpInstallConfig,
  buildOpenCodeInstallConfig,
  stringifyClaudeCodeInstallConfig,
  stringifyInstallConfig,
} from "../../../packages/shared/src/install-config.ts";

const baseInput = {
  serverUrl: "https://mcp.comie.dev/mcp",
  mcpToken: "mcp_test_token",
};

function headersFor(input: Parameters<typeof buildMcpInstallConfig>[0]) {
  return buildMcpInstallConfig(input).mcpServers.comie.headers;
}

describe("buildMcpInstallConfig", () => {
  test("emits streamable HTTP MCP config", () => {
    const config = buildMcpInstallConfig({
      ...baseInput,
      selectedIntegrations: ["postgres"],
    });

    expect(config.mcpServers.comie).toMatchObject({
      type: "http",
      url: "https://mcp.comie.dev/mcp",
    });
  });

  test("emits client-specific install formats", () => {
    const input: Parameters<typeof buildMcpInstallConfig>[0] = {
      ...baseInput,
      selectedIntegrations: ["postgres"],
    };

    const cursorConfig = buildCursorInstallConfig(input);
    expect(cursorConfig.mcpServers.comie).toMatchObject({
      url: "https://mcp.comie.dev/mcp",
    });
    expect(cursorConfig.mcpServers.comie).not.toHaveProperty("type");

    const claudeConfig = stringifyClaudeCodeInstallConfig(input);
    expect(claudeConfig).toContain("claude mcp add --transport http --scope local");
    expect(claudeConfig.split("\n").slice(0, 3)).toEqual([
      "claude mcp add --transport http --scope local \\",
      "  'comie' \\",
      "  'https://mcp.comie.dev/mcp' \\",
    ]);
    expect(claudeConfig).toContain("--header 'Authorization: Bearer mcp_test_token'");
    expect(claudeConfig).toContain(
      "--header 'X-Postgres-Url: postgresql://readonly_user:PASSWORD@HOST:5432/DB?sslmode=require'",
    );
    expect(claudeConfig).toContain("'comie'");
    expect(claudeConfig).toContain("'https://mcp.comie.dev/mcp'");

    const codexConfig = stringifyInstallConfig(input, "codex");
    expect(codexConfig).toContain("mkdir -p ~/.codex");
    expect(codexConfig).toContain("cat <<'EOF' >> ~/.codex/config.toml");
    expect(codexConfig).toContain('[mcp_servers."comie"]');
    expect(codexConfig).toContain('url = "https://mcp.comie.dev/mcp"');
    expect(codexConfig).toContain('"Authorization" = "Bearer mcp_test_token"');
    expect(codexConfig).toContain('"X-Postgres-Url" = "postgresql://readonly_user:PASSWORD@HOST:5432/DB?sslmode=require"');
    expect(codexConfig).toContain("EOF");

    const openCodeConfig = buildOpenCodeInstallConfig(input);
    expect(openCodeConfig.mcp.comie).toMatchObject({
      type: "remote",
      url: "https://mcp.comie.dev/mcp",
      enabled: true,
      oauth: false,
    });
  });

  test("uses only selected Railway token mode", () => {
    expect(
      headersFor({
        ...baseInput,
        selectedIntegrations: ["railway"],
      }),
    ).toMatchObject({
      "X-Railway-Token": "railway_...",
    });

    const projectTokenHeaders = headersFor({
      ...baseInput,
      selectedIntegrations: ["railway"],
      selectedAuthOptions: { railway: "project-token" },
    });

    expect(projectTokenHeaders).toMatchObject({
      "X-Railway-Project-Token": "project-token",
    });
    expect(projectTokenHeaders).not.toHaveProperty("X-Railway-Token");
  });

  test("uses only selected Google Cloud Logging auth mode", () => {
    expect(
      headersFor({
        ...baseInput,
        selectedIntegrations: ["gcp-logging"],
      }),
    ).toMatchObject({
      "X-GCP-Access-Token": "ya29...",
    });

    const serviceAccountHeaders = headersFor({
      ...baseInput,
      selectedIntegrations: ["gcp-logging"],
      selectedAuthOptions: { "gcp-logging": "service-account" },
    });

    expect(serviceAccountHeaders).toMatchObject({
      "X-GCP-Logging-Service-Account-Key-Base64": "base64-service-account-json",
    });
    expect(serviceAccountHeaders).not.toHaveProperty("X-GCP-Access-Token");
  });

  test("switches database and cache providers between URL and field modes", () => {
    const urlHeaders = headersFor({
      ...baseInput,
      selectedIntegrations: ["postgres", "mysql", "redis"],
    });

    expect(urlHeaders).toMatchObject({
      "X-Postgres-Url": expect.any(String),
      "X-MySQL-Url": expect.any(String),
      "X-Redis-Url": expect.any(String),
    });
    expect(urlHeaders).not.toHaveProperty("X-Postgres-Host");
    expect(urlHeaders).not.toHaveProperty("X-MySQL-Host");
    expect(urlHeaders).not.toHaveProperty("X-Redis-Host");

    const fieldHeaders = headersFor({
      ...baseInput,
      selectedIntegrations: ["postgres", "mysql", "redis"],
      selectedAuthOptions: {
        postgres: "connection-fields",
        mysql: "connection-fields",
        redis: "connection-fields",
      },
    });

    expect(fieldHeaders).toMatchObject({
      "X-Postgres-Host": "db.example.com",
      "X-Postgres-Database": "app",
      "X-Postgres-User": "readonly_user",
      "X-MySQL-Host": "db.example.com",
      "X-MySQL-Database": "app",
      "X-MySQL-User": "readonly_user",
      "X-Redis-Host": "redis.example.com",
    });
    expect(fieldHeaders).not.toHaveProperty("X-Postgres-Url");
    expect(fieldHeaders).not.toHaveProperty("X-MySQL-Url");
    expect(fieldHeaders).not.toHaveProperty("X-Redis-Url");
  });
});
