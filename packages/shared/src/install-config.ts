import { integrationCatalog, type IntegrationId } from "./integrations";

export type InstallConfigInput = {
  serverUrl: string;
  mcpToken: string;
  selectedIntegrations: IntegrationId[];
};

export function buildMcpInstallConfig(input: InstallConfigInput) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${input.mcpToken}`,
    "X-MCP-Integrations": input.selectedIntegrations.join(","),
  };

  for (const integration of integrationCatalog) {
    if (!input.selectedIntegrations.includes(integration.id)) continue;

    for (const header of integration.headers) {
      if (!header.required && header.secret && !header.includeInInstallConfig) continue;

      headers[header.name] = header.placeholder;
    }
  }

  return {
    mcpServers: {
      "data-mcp": {
        url: input.serverUrl,
        headers,
      },
    },
  };
}

export function stringifyInstallConfig(input: InstallConfigInput) {
  return JSON.stringify(buildMcpInstallConfig(input), null, 2);
}
