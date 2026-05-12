import {
  getHeadersForAuthOption,
  getSelectedAuthOptionId,
  integrationCatalog,
  isHeaderRequiredForAuthOption,
  type IntegrationAuthSelections,
  type IntegrationId,
} from "./integrations";

export type InstallConfigInput = {
  serverUrl: string;
  mcpToken: string;
  selectedIntegrations: IntegrationId[];
  selectedAuthOptions?: IntegrationAuthSelections;
};

export type McpInstallClientId = "claude-code" | "cursor" | "codex" | "opencode" | "generic";
export type McpInstallScopeId = "local" | "project";

export const mcpInstallScopes = [
  {
    id: "local",
    name: "Local",
    description: "Private to your machine or user account. Use this for real tokens and customer secrets.",
  },
  {
    id: "project",
    name: "Project",
    description: "Stored in the repository for the current project. Share only after replacing secrets with env references or placeholders.",
  },
] as const satisfies ReadonlyArray<{
  id: McpInstallScopeId;
  name: string;
  description: string;
}>;

export const mcpInstallClients = [
  {
    id: "claude-code",
    name: "Claude Code",
    scopePaths: {
      local: "Run from the target project. Writes a private local entry to ~/.claude.json.",
      project: "Change --scope local to --scope project to write .mcp.json for the repository.",
    },
    language: "bash",
    description: "Claude Code command for a Streamable HTTP MCP server with request headers.",
  },
  {
    id: "cursor",
    name: "Cursor",
    scopePaths: {
      local: "~/.cursor/mcp.json",
      project: ".cursor/mcp.json",
    },
    language: "json",
    description: "Cursor MCP server config with the remote URL and request headers.",
  },
  {
    id: "codex",
    name: "Codex",
    scopePaths: {
      local: "Appends the server to ~/.codex/config.toml for this machine.",
      project: "Use .codex/config.toml in a trusted project if you want a project-scoped setup.",
    },
    language: "bash",
    description: "Codex command snippet that installs Streamable HTTP MCP config with static headers.",
  },
  {
    id: "opencode",
    name: "OpenCode",
    scopePaths: {
      local: "~/.config/opencode/opencode.json",
      project: "opencode.json or opencode.jsonc in the project root",
    },
    language: "json",
    description: "OpenCode remote MCP config with OAuth auto-detection disabled for header auth.",
  },
  {
    id: "generic",
    name: "Generic MCP Client",
    scopePaths: {
      local: "Your client's local MCP config",
      project: "Your client's project MCP config",
    },
    language: "json",
    description: "Standard Streamable HTTP MCP server config with request headers.",
  },
] as const satisfies ReadonlyArray<{
  id: McpInstallClientId;
  name: string;
  scopePaths: Record<McpInstallScopeId, string>;
  language: "bash" | "json" | "toml";
  description: string;
}>;

const MCP_SERVER_NAME = "comie";

const integrationServerAliases: Partial<Record<IntegrationId, IntegrationId>> = {
  supabase: "postgres",
};

function resolveServerIntegrationId(id: IntegrationId): IntegrationId {
  return integrationServerAliases[id] ?? id;
}

export function buildMcpInstallHeaders(input: InstallConfigInput) {
  const serverIntegrations = Array.from(
    new Set(input.selectedIntegrations.map(resolveServerIntegrationId)),
  );

  const headers: Record<string, string> = {
    Authorization: `Bearer ${input.mcpToken}`,
    "X-MCP-Integrations": serverIntegrations.join(","),
  };

  for (const integration of integrationCatalog) {
    if (!input.selectedIntegrations.includes(integration.id)) continue;

    const authOptionId = getSelectedAuthOptionId(integration, input.selectedAuthOptions);

    for (const header of getHeadersForAuthOption(integration, authOptionId)) {
      const required = isHeaderRequiredForAuthOption(header, authOptionId);
      if (!required && header.secret && !header.includeInInstallConfig) continue;

      headers[header.name] = header.placeholder;
    }
  }

  return headers;
}

export function buildMcpInstallConfig(input: InstallConfigInput) {
  const headers = buildMcpInstallHeaders(input);

  return {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: "http",
        url: input.serverUrl,
        headers,
      },
    },
  };
}

export function buildCursorInstallConfig(input: InstallConfigInput) {
  const headers = buildMcpInstallHeaders(input);

  return {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        url: input.serverUrl,
        headers,
      },
    },
  };
}

export function buildOpenCodeInstallConfig(input: InstallConfigInput) {
  const headers = buildMcpInstallHeaders(input);

  return {
    $schema: "https://opencode.ai/config.json",
    mcp: {
      [MCP_SERVER_NAME]: {
        type: "remote",
        url: input.serverUrl,
        enabled: true,
        oauth: false,
        headers,
      },
    },
  };
}

export function stringifyCodexInstallConfig(input: InstallConfigInput) {
  const headers = buildMcpInstallHeaders(input);
  const serverTable = `mcp_servers.${tomlKey(MCP_SERVER_NAME)}`;
  const configLines = [
    `[${serverTable}]`,
    `url = ${tomlString(input.serverUrl)}`,
    "enabled = true",
    "",
    `[${serverTable}.http_headers]`,
  ];

  for (const [name, value] of Object.entries(headers)) {
    configLines.push(`${tomlKey(name)} = ${tomlString(value)}`);
  }

  const lines = ["mkdir -p ~/.codex", "cat <<'EOF' >> ~/.codex/config.toml", "", ...configLines, "EOF"];

  return lines.join("\n");
}

export function stringifyClaudeCodeInstallConfig(input: InstallConfigInput) {
  const headers = buildMcpInstallHeaders(input);
  const lines = ["claude mcp add --transport http --scope local \\"];

  lines.push(`  ${shellString(MCP_SERVER_NAME)} \\`);
  lines.push(`  ${shellString(input.serverUrl)} \\`);

  for (const [name, value] of Object.entries(headers)) {
    lines.push(`  --header ${shellString(`${name}: ${value}`)} \\`);
  }

  lines[lines.length - 1] = lines[lines.length - 1]?.replace(/ \\$/, "") ?? "";

  return lines.join("\n");
}

export function stringifyInstallConfig(
  input: InstallConfigInput,
  client: McpInstallClientId = "claude-code",
) {
  if (client === "cursor") return JSON.stringify(buildCursorInstallConfig(input), null, 2);
  if (client === "codex") return stringifyCodexInstallConfig(input);
  if (client === "opencode") return JSON.stringify(buildOpenCodeInstallConfig(input), null, 2);
  if (client === "generic") return JSON.stringify(buildMcpInstallConfig(input), null, 2);

  return stringifyClaudeCodeInstallConfig(input);
}

function tomlKey(value: string) {
  return JSON.stringify(value);
}

function tomlString(value: string) {
  return JSON.stringify(value);
}

function shellString(value: string) {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
