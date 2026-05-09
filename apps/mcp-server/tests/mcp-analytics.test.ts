import { describe, expect, test } from "vitest";
import { classifyMcpClient, sanitizeMcpAnalyticsProperties } from "../src/server/analytics.js";

describe("MCP analytics", () => {
  test("classifies known MCP client user agents without returning raw values", () => {
    expect(classifyMcpClient({ "user-agent": "Cursor/1.0" })).toBe("cursor");
    expect(classifyMcpClient({ "user-agent": "Claude Code" })).toBe("claude");
    expect(classifyMcpClient({ "user-agent": "OpenAI Codex" })).toBe("codex");
    expect(classifyMcpClient({ "user-agent": "opencode" })).toBe("opencode");
    expect(classifyMcpClient({ "user-agent": "Custom MCP Client" })).toBe("other");
    expect(classifyMcpClient({})).toBe("unknown");
  });

  test("redacts secret-like analytics properties", () => {
    expect(
      sanitizeMcpAnalyticsProperties({
        duration_ms: 42,
        message: "token=phx_abcdefghijklmnopqrstuvwxyz1234567890",
        nested: {
          authorization: "Bearer secret-value",
        },
        tool_name: "postgres_query",
      }),
    ).toEqual({
      duration_ms: 42,
      message: "token=ph_[REDACTED]",
      nested: {
        authorization: "[REDACTED]",
      },
      tool_name: "postgres_query",
    });
  });
});
