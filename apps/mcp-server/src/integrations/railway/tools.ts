import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import {
  createRailwayAdapter,
  type RailwayAdapter,
  type RailwayCustomDomainAvailableInput,
  type RailwayCustomDomainInput,
  type RailwayDeploymentsInput,
  type RailwayDomainsInput,
  type RailwayEnvironmentInput,
  type RailwayEnvironmentListInput,
  type RailwayEnvironmentLogsInput,
  type RailwayLogsInput,
  type RailwayProjectInput,
  type RailwayProjectListInput,
  type RailwayProjectMembersInput,
  type RailwayServiceDeploymentVariablesInput,
  type RailwayServiceInput,
  type RailwayServiceInstanceInput,
  type RailwayTcpProxiesInput,
  type RailwayVariablesInput,
  type RailwayVolumeInstanceInput,
  type RailwayWorkspaceInput,
} from "./adapter.js";
import { loadRailwayConfigFromHeaders, type RailwayConfig } from "./config.js";

const limitSchema = z.number().int().positive().max(100).optional().describe("Maximum results. Capped by X-Railway-Max-Results.");
const logLimitSchema = z.number().int().positive().max(1_000).optional().describe("Maximum log lines. Capped by X-Railway-Log-Limit.");
const projectIdSchema = z.string().min(1).optional().describe("Railway project ID. Defaults to X-Railway-Project-Id, or the project token scope.");
const environmentIdSchema = z.string().min(1).optional().describe("Railway environment ID. Defaults to X-Railway-Environment-Id, or the project token scope.");
const serviceIdSchema = z.string().min(1).optional().describe("Railway service ID. Defaults to X-Railway-Service-Id when set.");
const requiredServiceIdSchema = z.string().min(1).describe("Railway service ID.");
const deploymentIdSchema = z.string().min(1).describe("Railway deployment ID.");
const filterSchema = z.string().min(1).optional().describe("Railway log filter syntax, such as @level:error or a search term.");
const timeRangeSchema = {
  startDate: z.string().min(1).optional().describe("Optional log range start in ISO 8601 format."),
  endDate: z.string().min(1).optional().describe("Optional log range end in ISO 8601 format."),
};
const workspaceScopedSchema = {
  workspaceId: z.string().min(1).optional().describe("Railway workspace ID. Defaults to X-Railway-Workspace-Id."),
};
const projectScopedSchema = {
  projectId: projectIdSchema,
};
const environmentScopedSchema = {
  ...projectScopedSchema,
  environmentId: environmentIdSchema,
  serviceId: serviceIdSchema,
};

export function registerRailwayTools(server: McpServer, defaultConfig: RailwayConfig) {
  registerRailwayTool(
    server,
    "railway_token_info",
    "[Railway] Verify the configured Railway token and return account, workspace, or project-token scope information.",
    {},
    async (_args: Record<string, never>, { adapter }) => ok("scope", await adapter.getTokenInfo()),
  );

  registerRailwayTool(
    server,
    "railway_whoami",
    "[Railway] Get the authenticated Railway account. Only works with account or OAuth tokens, not workspace or project tokens.",
    {},
    async (_args: Record<string, never>, { adapter }) => ok("account", await adapter.getAuthenticatedUser()),
  );

  registerRailwayTool(
    server,
    "railway_project_token_scope",
    "[Railway] Get projectId and environmentId for a Railway project token.",
    {},
    async (_args: Record<string, never>, { adapter }) => ok("scope", await adapter.getProjectToken()),
  );

  registerRailwayTool(
    server,
    "railway_workspace",
    "[Railway] Get a Railway workspace and member list by workspace ID.",
    workspaceScopedSchema,
    async (args: RailwayWorkspaceInput, { adapter }) => ok("workspace", await adapter.getWorkspace(args)),
  );

  registerRailwayTool(
    server,
    "railway_regions",
    "[Railway] List available Railway regions.",
    {},
    async (_args: Record<string, never>, { adapter }) => ok("regions", await adapter.listRegions()),
  );

  registerRailwayTool(
    server,
    "railway_projects",
    "[Railway] List Railway projects visible to the configured token. Use workspaceId for workspace-scoped tokens.",
    { ...workspaceScopedSchema, limit: limitSchema },
    async (args: RailwayProjectListInput, { adapter }) => ok("projects", await adapter.listProjects(args)),
  );

  registerRailwayTool(
    server,
    "railway_project",
    "[Railway] Get one Railway project with services and environments.",
    projectScopedSchema,
    async (args: RailwayProjectInput, { adapter }) => ok("project", await adapter.getProject(args)),
  );

  registerRailwayTool(
    server,
    "railway_project_members",
    "[Railway] List members for a Railway project.",
    projectScopedSchema,
    async (args: RailwayProjectMembersInput, { adapter }) => ok("members", await adapter.listProjectMembers(args)),
  );

  registerRailwayTool(
    server,
    "railway_services",
    "[Railway] List services for a Railway project.",
    projectScopedSchema,
    async (args: RailwayProjectInput, { adapter }) => ok("services", await adapter.listServices(args)),
  );

  registerRailwayTool(
    server,
    "railway_service",
    "[Railway] Get one Railway service by service ID.",
    { serviceId: requiredServiceIdSchema },
    async (args: Required<RailwayServiceInput>, { adapter }) => ok("service", await adapter.getService(args)),
  );

  registerRailwayTool(
    server,
    "railway_service_instance",
    "[Railway] Get service configuration for a Railway service in an environment.",
    { serviceId: serviceIdSchema, environmentId: environmentIdSchema },
    async (args: RailwayServiceInstanceInput, { adapter }) => ok("serviceInstance", await adapter.getServiceInstance(args)),
  );

  registerRailwayTool(
    server,
    "railway_service_limits",
    "[Railway] Get resource limits for a Railway service instance.",
    { serviceId: serviceIdSchema, environmentId: environmentIdSchema },
    async (args: RailwayServiceInstanceInput, { adapter }) => ok("limits", await adapter.getServiceLimits(args)),
  );

  registerRailwayTool(
    server,
    "railway_environments",
    "[Railway] List environments for a Railway project.",
    {
      ...projectScopedSchema,
      isEphemeral: z.boolean().optional().describe("Optional filter for ephemeral PR/preview environments."),
      limit: limitSchema,
    },
    async (args: RailwayEnvironmentListInput, { adapter }) => ok("environments", await adapter.listEnvironments(args)),
  );

  registerRailwayTool(
    server,
    "railway_environment",
    "[Railway] Get one Railway environment with service instances.",
    { environmentId: environmentIdSchema },
    async (args: RailwayEnvironmentInput, { adapter }) => ok("environment", await adapter.getEnvironment(args)),
  );

  registerRailwayTool(
    server,
    "railway_deployments",
    "[Railway] List deployments for a Railway service in an environment.",
    {
      ...environmentScopedSchema,
      successfulOnly: z.boolean().optional().describe("Only include successful deployments."),
      limit: limitSchema,
    },
    async (args: RailwayDeploymentsInput, { adapter }) => ok("deployments", await adapter.listDeployments(args)),
  );

  registerRailwayTool(
    server,
    "railway_latest_deployment",
    "[Railway] Get the latest successful deployment for a Railway service in an environment.",
    environmentScopedSchema,
    async (args: RailwayDeploymentsInput, { adapter }) => ok("deployment", await adapter.getLatestDeployment(args)),
  );

  registerRailwayTool(
    server,
    "railway_deployment",
    "[Railway] Get one Railway deployment by deployment ID.",
    { deploymentId: deploymentIdSchema },
    async (args: { deploymentId: string }, { adapter }) => ok("deployment", await adapter.getDeployment(args)),
  );

  registerRailwayTool(
    server,
    "railway_build_logs",
    "[Railway] Read build logs for a Railway deployment. Secret-looking values are redacted.",
    { deploymentId: deploymentIdSchema, limit: logLimitSchema },
    async (args: RailwayLogsInput, { adapter }) => ok("logs", await adapter.getBuildLogs(args)),
  );

  registerRailwayTool(
    server,
    "railway_deployment_logs",
    "[Railway] Read runtime logs for a Railway deployment. Secret-looking values are redacted.",
    { deploymentId: deploymentIdSchema, limit: logLimitSchema, filter: filterSchema, ...timeRangeSchema },
    async (args: RailwayLogsInput, { adapter }) => ok("logs", await adapter.getDeploymentLogs(args)),
  );

  registerRailwayTool(
    server,
    "railway_environment_logs",
    "[Railway] Read logs across all services in a Railway environment. Secret-looking values are redacted.",
    { environmentId: environmentIdSchema, limit: logLimitSchema, filter: filterSchema },
    async (args: RailwayEnvironmentLogsInput, { adapter }) => ok("logs", await adapter.getEnvironmentLogs(args)),
  );

  registerRailwayTool(
    server,
    "railway_http_logs",
    "[Railway] Read HTTP request logs for a Railway deployment.",
    { deploymentId: deploymentIdSchema, limit: logLimitSchema },
    async (args: RailwayLogsInput, { adapter }) => ok("logs", await adapter.getHttpLogs(args)),
  );

  registerRailwayTool(
    server,
    "railway_variables",
    "[Railway] List Railway variable names with values redacted. Values are never returned.",
    { ...environmentScopedSchema, unrendered: z.boolean().optional().describe("Return references like ${{Service.VAR}} instead of resolved values before redaction.") },
    async (args: RailwayVariablesInput, { adapter }) => ok("variables", await adapter.listVariables(args), false),
  );

  registerRailwayTool(
    server,
    "railway_variables_for_deployment",
    "[Railway] List rendered variables for a service deployment with values redacted.",
    { projectId: projectIdSchema, environmentId: environmentIdSchema, serviceId: requiredServiceIdSchema },
    async (args: RailwayServiceDeploymentVariablesInput, { adapter }) => ok("variables", await adapter.listVariablesForServiceDeployment(args), false),
  );

  registerRailwayTool(
    server,
    "railway_domains",
    "[Railway] List Railway-provided and custom domains for a service.",
    { projectId: projectIdSchema, environmentId: environmentIdSchema, serviceId: requiredServiceIdSchema },
    async (args: RailwayDomainsInput, { adapter }) => ok("domains", await adapter.listDomains(args)),
  );

  registerRailwayTool(
    server,
    "railway_custom_domain",
    "[Railway] Get custom domain DNS and certificate status.",
    { projectId: projectIdSchema, customDomainId: z.string().min(1).describe("Railway custom domain ID.") },
    async (args: RailwayCustomDomainInput, { adapter }) => ok("customDomain", await adapter.getCustomDomain(args)),
  );

  registerRailwayTool(
    server,
    "railway_custom_domain_available",
    "[Railway] Check whether a custom domain is available to add on Railway.",
    { domain: z.string().min(1).describe("Domain name to check, such as api.example.com.") },
    async (args: RailwayCustomDomainAvailableInput, { adapter }) => ok("availability", await adapter.checkCustomDomainAvailable(args)),
  );

  registerRailwayTool(
    server,
    "railway_tcp_proxies",
    "[Railway] List TCP proxies for a service in an environment.",
    { serviceId: requiredServiceIdSchema, environmentId: environmentIdSchema },
    async (args: RailwayTcpProxiesInput, { adapter }) => ok("tcpProxies", await adapter.listTcpProxies(args)),
  );

  registerRailwayTool(
    server,
    "railway_volumes",
    "[Railway] List persistent volumes for a Railway project.",
    projectScopedSchema,
    async (args: RailwayProjectInput, { adapter }) => ok("volumes", await adapter.listVolumes(args)),
  );

  registerRailwayTool(
    server,
    "railway_volume_instance",
    "[Railway] Get details for a volume instance in an environment.",
    { volumeInstanceId: z.string().min(1).describe("Railway volume instance ID.") },
    async (args: RailwayVolumeInstanceInput, { adapter }) => ok("volumeInstance", await adapter.getVolumeInstance(args)),
  );

  registerRailwayTool(
    server,
    "railway_volume_backups",
    "[Railway] List backups for a Railway volume instance.",
    { volumeInstanceId: z.string().min(1).describe("Railway volume instance ID.") },
    async (args: RailwayVolumeInstanceInput, { adapter }) => ok("backups", await adapter.listVolumeBackups(args)),
  );

  registerRailwayTool(
    server,
    "railway_volume_backup_schedules",
    "[Railway] List backup schedules for a Railway volume instance.",
    { volumeInstanceId: z.string().min(1).describe("Railway volume instance ID.") },
    async (args: RailwayVolumeInstanceInput, { adapter }) => ok("backupSchedules", await adapter.listVolumeBackupSchedules(args)),
  );

  void defaultConfig;
}

function ok(key: string, value: unknown, redact = true) {
  return {
    ok: true,
    engine: "railway",
    [key]: redact ? redactSecrets(value) : value,
  };
}

function registerRailwayTool<TArgs extends object>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, context: { adapter: RailwayAdapter; config: RailwayConfig }) => Promise<unknown>,
) {
  server.registerTool(toolName, { description, inputSchema }, async (args, extra) => {
    const startedAt = Date.now();
    let success = false;
    let adapter: RailwayAdapter | null = null;

    try {
      const config = loadRailwayConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra));
      adapter = createRailwayAdapter(config);
      const result = await handler(args as TArgs, { adapter, config });
      success = Boolean(result && typeof result === "object" && "ok" in result && result.ok === true);
      return jsonContent(redactSecrets(result));
    } catch (error) {
      return jsonContent({
        ok: false,
        engine: "railway",
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await adapter?.close().catch(() => undefined);
      auditToolCall({
        toolName,
        engine: "railway",
        durationMs: Date.now() - startedAt,
        success,
        workspaceId: getWorkspaceIdPlaceholder(),
      });
    }
  });
}
