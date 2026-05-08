import { redactSecrets } from "../../security/redaction.js";
import { isRailwayConfigured, type RailwayConfig } from "./config.js";

export interface RailwayListInput {
  limit?: number;
}

export interface RailwayWorkspaceInput {
  workspaceId?: string;
}

export interface RailwayProjectListInput extends RailwayListInput, RailwayWorkspaceInput {}

export interface RailwayProjectInput {
  projectId?: string;
}

export interface RailwayProjectMembersInput extends RailwayProjectInput {}

export interface RailwayServiceInput {
  serviceId?: string;
}

export interface RailwayServiceInstanceInput extends RailwayServiceInput {
  environmentId?: string;
}

export interface RailwayEnvironmentListInput extends RailwayProjectInput, RailwayListInput {
  isEphemeral?: boolean;
}

export interface RailwayEnvironmentInput {
  environmentId?: string;
}

export interface RailwayDeploymentsInput extends RailwayProjectInput, RailwayServiceInput, RailwayEnvironmentInput, RailwayListInput {
  successfulOnly?: boolean;
}

export interface RailwayDeploymentInput {
  deploymentId: string;
}

export interface RailwayLogsInput extends RailwayDeploymentInput {
  limit?: number;
  filter?: string;
  startDate?: string;
  endDate?: string;
}

export interface RailwayEnvironmentLogsInput extends RailwayEnvironmentInput, RailwayListInput {
  filter?: string;
}

export interface RailwayVariablesInput extends RailwayProjectInput, RailwayServiceInput, RailwayEnvironmentInput {
  unrendered?: boolean;
}

export interface RailwayServiceDeploymentVariablesInput extends RailwayProjectInput, Required<RailwayServiceInput>, RailwayEnvironmentInput {}

export interface RailwayDomainsInput extends RailwayProjectInput, Required<RailwayServiceInput>, RailwayEnvironmentInput {}

export interface RailwayCustomDomainInput extends RailwayProjectInput {
  customDomainId: string;
}

export interface RailwayCustomDomainAvailableInput {
  domain: string;
}

export interface RailwayTcpProxiesInput extends Required<RailwayServiceInput>, RailwayEnvironmentInput {}

export interface RailwayVolumeInstanceInput {
  volumeInstanceId: string;
}

export interface RailwayAdapter {
  engine: "railway";
  getTokenInfo(): Promise<unknown>;
  getAuthenticatedUser(): Promise<unknown>;
  getProjectToken(): Promise<unknown>;
  getWorkspace(input?: RailwayWorkspaceInput): Promise<unknown>;
  listRegions(): Promise<unknown>;
  listProjects(input?: RailwayProjectListInput): Promise<unknown>;
  getProject(input: RailwayProjectInput): Promise<unknown>;
  listProjectMembers(input: RailwayProjectMembersInput): Promise<unknown>;
  listServices(input: RailwayProjectInput): Promise<unknown>;
  getService(input: Required<RailwayServiceInput>): Promise<unknown>;
  getServiceInstance(input: RailwayServiceInstanceInput): Promise<unknown>;
  getServiceLimits(input: RailwayServiceInstanceInput): Promise<unknown>;
  listEnvironments(input?: RailwayEnvironmentListInput): Promise<unknown>;
  getEnvironment(input: RailwayEnvironmentInput): Promise<unknown>;
  listDeployments(input?: RailwayDeploymentsInput): Promise<unknown>;
  getLatestDeployment(input?: RailwayDeploymentsInput): Promise<unknown>;
  getDeployment(input: RailwayDeploymentInput): Promise<unknown>;
  getBuildLogs(input: RailwayLogsInput): Promise<unknown>;
  getDeploymentLogs(input: RailwayLogsInput): Promise<unknown>;
  getEnvironmentLogs(input?: RailwayEnvironmentLogsInput): Promise<unknown>;
  getHttpLogs(input: RailwayLogsInput): Promise<unknown>;
  listVariables(input?: RailwayVariablesInput): Promise<unknown>;
  listVariablesForServiceDeployment(input: RailwayServiceDeploymentVariablesInput): Promise<unknown>;
  listDomains(input: RailwayDomainsInput): Promise<unknown>;
  getCustomDomain(input: RailwayCustomDomainInput): Promise<unknown>;
  checkCustomDomainAvailable(input: RailwayCustomDomainAvailableInput): Promise<unknown>;
  listTcpProxies(input: RailwayTcpProxiesInput): Promise<unknown>;
  listVolumes(input: RailwayProjectInput): Promise<unknown>;
  getVolumeInstance(input: RailwayVolumeInstanceInput): Promise<unknown>;
  listVolumeBackups(input: RailwayVolumeInstanceInput): Promise<unknown>;
  listVolumeBackupSchedules(input: RailwayVolumeInstanceInput): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

type GraphqlPrimitive = string | number | boolean | null;
type GraphqlValue = GraphqlPrimitive | GraphqlValue[] | { [key: string]: GraphqlValue | undefined };

type GraphqlEnvelope<TData> = {
  data?: TData;
  errors?: Array<{ message?: string; path?: unknown; extensions?: unknown }>;
};

type RailwayConnection = {
  edges?: unknown[];
  pageInfo?: unknown;
};

type ProjectTokenScope = {
  projectId: string;
  environmentId: string;
};

export class RailwayApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "RailwayApiError";
  }
}

export function createRailwayAdapter(config: RailwayConfig): RailwayAdapter {
  let projectTokenScopePromise: Promise<ProjectTokenScope> | null = null;

  function assertConfigured() {
    if (!isRailwayConfigured(config)) {
      throw new Error("Railway is not configured. Set RAILWAY_TOKEN or pass X-Railway-Token.");
    }
  }

  async function requestGraphql<TData>(query: string): Promise<TData> {
    assertConfigured();

    const authHeader = config.tokenType === "project"
      ? { "Project-Access-Token": config.token }
      : { Authorization: `Bearer ${config.token}` };
    const response = await fetch(config.apiBase, {
      method: "POST",
      signal: AbortSignal.timeout(config.timeoutMs),
      headers: {
        ...authHeader,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json")
      ? ((await response.json()) as GraphqlEnvelope<TData>)
      : await response.text();

    if (!response.ok) {
      throw new RailwayApiError(
        `Railway request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`,
        response.status,
      );
    }

    if (!body || typeof body !== "object") {
      throw new RailwayApiError("Railway returned a non-JSON GraphQL response.", response.status);
    }

    if (Array.isArray(body.errors) && body.errors.length > 0) {
      throw new RailwayApiError(
        `Railway GraphQL error: ${JSON.stringify(redactSecrets(body.errors))}`,
        response.status,
      );
    }

    if (!("data" in body)) {
      throw new RailwayApiError("Railway GraphQL response did not include data.", response.status);
    }

    return body.data as TData;
  }

  async function getProjectTokenScope() {
    if (config.tokenType !== "project") {
      throw new Error("Railway project token scope is only available when using X-Railway-Project-Token or X-Railway-Token-Type: project.");
    }

    projectTokenScopePromise ??= requestGraphql<{ projectToken: ProjectTokenScope }>(`
      query RailwayProjectToken {
        projectToken {
          projectId
          environmentId
        }
      }
    `).then((data) => data.projectToken);

    return projectTokenScopePromise;
  }

  async function resolveProjectId(projectId: string | undefined) {
    if (projectId) return projectId;
    if (config.projectId) return config.projectId;
    if (config.tokenType === "project") return (await getProjectTokenScope()).projectId;

    throw new Error("Railway projectId is required. Pass projectId or set X-Railway-Project-Id.");
  }

  async function resolveEnvironmentId(environmentId: string | undefined) {
    if (environmentId) return environmentId;
    if (config.environmentId) return config.environmentId;
    if (config.tokenType === "project") return (await getProjectTokenScope()).environmentId;

    throw new Error("Railway environmentId is required. Pass environmentId or set X-Railway-Environment-Id.");
  }

  function resolveServiceId(serviceId: string | undefined) {
    const value = serviceId ?? config.serviceId;

    if (!value) {
      throw new Error("Railway serviceId is required. Pass serviceId or set X-Railway-Service-Id.");
    }

    return value;
  }

  function resolveWorkspaceId(workspaceId: string | undefined) {
    const value = workspaceId ?? config.workspaceId;

    if (!value) {
      throw new Error("Railway workspaceId is required. Pass workspaceId or set X-Railway-Workspace-Id.");
    }

    return value;
  }

  async function queryProject(projectId: string) {
    const data = await requestGraphql<{ project: unknown }>(`
      query RailwayProject {
        project(id: ${graphqlString(projectId)}) {
          id
          name
          description
          createdAt
          updatedAt
          services {
            edges {
              node {
                id
                name
                icon
              }
            }
          }
          environments {
            edges {
              node {
                id
                name
              }
            }
          }
        }
      }
    `);

    return data.project;
  }

  return {
    engine: "railway",

    async getTokenInfo() {
      if (config.tokenType === "project") {
        return { tokenType: "project", scope: await getProjectTokenScope() };
      }

      if (config.workspaceId) {
        return { tokenType: "bearer", workspace: await this.getWorkspace({}) };
      }

      return {
        tokenType: "bearer",
        scope: "unknown",
        message: "Account and OAuth tokens can be validated with railway_whoami. Workspace tokens require X-Railway-Workspace-Id because Railway does not expose the workspace ID from the token alone.",
      };
    },

    async getAuthenticatedUser() {
      const data = await requestGraphql<{ me: unknown }>(`
        query RailwayMe {
          me {
            id
            name
            email
          }
        }
      `);

      return data.me;
    },

    async getProjectToken() {
      return getProjectTokenScope();
    },

    async getWorkspace(input) {
      const workspaceId = resolveWorkspaceId(input?.workspaceId);
      const data = await requestGraphql<{ workspace: unknown }>(`
        query RailwayWorkspace {
          workspace(workspaceId: ${graphqlString(workspaceId)}) {
            id
            name
            members {
              id
              name
              email
              role
            }
          }
        }
      `);

      return data.workspace;
    },

    async listRegions() {
      const data = await requestGraphql<{ regions: unknown }>(`
        query RailwayRegions {
          regions {
            name
            country
            location
          }
        }
      `);

      return data.regions;
    },

    async listProjects(input) {
      const limit = capLimit(input?.limit, config.maxResults, 100);
      const workspaceId = input?.workspaceId ?? config.workspaceId;

      if (config.tokenType === "project" && !workspaceId) {
        const scope = await getProjectTokenScope();
        return {
          edges: [{ node: await queryProject(scope.projectId) }],
          pageInfo: { hasNextPage: false, endCursor: null },
        };
      }

      const data = await requestGraphql<{ projects: RailwayConnection }>(`
        query RailwayProjects {
          projects${graphqlFieldArgs({ workspaceId })} {
            edges {
              node {
                id
                name
                description
                createdAt
                updatedAt
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      `);

      return limitConnection(data.projects, limit);
    },

    async getProject(input) {
      return queryProject(await resolveProjectId(input.projectId));
    },

    async listProjectMembers(input) {
      const projectId = await resolveProjectId(input.projectId);
      const data = await requestGraphql<{ projectMembers: unknown }>(`
        query RailwayProjectMembers {
          projectMembers(projectId: ${graphqlString(projectId)}) {
            id
            role
            user {
              id
              name
              email
            }
          }
        }
      `);

      return data.projectMembers;
    },

    async listServices(input) {
      const project = await queryProject(await resolveProjectId(input.projectId));
      return project && typeof project === "object" && "services" in project ? project.services : project;
    },

    async getService(input) {
      const data = await requestGraphql<{ service: unknown }>(`
        query RailwayService {
          service(id: ${graphqlString(input.serviceId)}) {
            id
            name
            icon
            createdAt
            projectId
          }
        }
      `);

      return data.service;
    },

    async getServiceInstance(input) {
      const serviceId = resolveServiceId(input.serviceId);
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ serviceInstance: unknown }>(`
        query RailwayServiceInstance {
          serviceInstance(serviceId: ${graphqlString(serviceId)}, environmentId: ${graphqlString(environmentId)}) {
            id
            serviceName
            startCommand
            buildCommand
            rootDirectory
            healthcheckPath
            region
            numReplicas
            restartPolicyType
            restartPolicyMaxRetries
            latestDeployment {
              id
              status
              createdAt
            }
          }
        }
      `);

      return data.serviceInstance;
    },

    async getServiceLimits(input) {
      const serviceId = resolveServiceId(input.serviceId);
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ serviceInstanceLimits: unknown }>(`
        query RailwayServiceInstanceLimits {
          serviceInstanceLimits(serviceId: ${graphqlString(serviceId)}, environmentId: ${graphqlString(environmentId)})
        }
      `);

      return data.serviceInstanceLimits;
    },

    async listEnvironments(input) {
      const projectId = await resolveProjectId(input?.projectId);
      const limit = capLimit(input?.limit, config.maxResults, 100);
      const data = await requestGraphql<{ environments: RailwayConnection }>(`
        query RailwayEnvironments {
          environments${graphqlFieldArgs({ projectId, isEphemeral: input?.isEphemeral })} {
            edges {
              node {
                id
                name
                createdAt
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      `);

      return limitConnection(data.environments, limit);
    },

    async getEnvironment(input) {
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ environment: unknown }>(`
        query RailwayEnvironment {
          environment(id: ${graphqlString(environmentId)}) {
            id
            name
            createdAt
            serviceInstances {
              edges {
                node {
                  id
                  serviceName
                  latestDeployment {
                    id
                    status
                  }
                }
              }
            }
          }
        }
      `);

      return data.environment;
    },

    async listDeployments(input) {
      const projectId = await resolveProjectId(input?.projectId);
      const environmentId = await resolveEnvironmentId(input?.environmentId);
      const serviceId = resolveServiceId(input?.serviceId);
      const limit = capLimit(input?.limit, config.maxResults, 100);
      const data = await requestGraphql<{ deployments: RailwayConnection }>(`
        query RailwayDeployments {
          deployments(input: ${graphqlInputObject({ projectId, serviceId, environmentId, status: input?.successfulOnly ? { successfulOnly: true } : undefined })}, first: ${limit}) {
            edges {
              node {
                id
                status
                createdAt
                url
                staticUrl
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      `);

      return data.deployments;
    },

    async getLatestDeployment(input) {
      const projectId = await resolveProjectId(input?.projectId);
      const environmentId = await resolveEnvironmentId(input?.environmentId);
      const serviceId = resolveServiceId(input?.serviceId);
      const data = await requestGraphql<{ deployments: RailwayConnection }>(`
        query RailwayLatestDeployment {
          deployments(input: ${graphqlInputObject({ projectId, serviceId, environmentId, status: { successfulOnly: true } })}, first: 1) {
            edges {
              node {
                id
                status
                url
                staticUrl
                createdAt
              }
            }
          }
        }
      `);

      return data.deployments;
    },

    async getDeployment(input) {
      const data = await requestGraphql<{ deployment: unknown }>(`
        query RailwayDeployment {
          deployment(id: ${graphqlString(input.deploymentId)}) {
            id
            status
            createdAt
            url
            staticUrl
            meta
            canRedeploy
            canRollback
          }
        }
      `);

      return data.deployment;
    },

    async getBuildLogs(input) {
      const limit = capLimit(input.limit, config.logLimit, 1_000);
      const data = await requestGraphql<{ buildLogs: unknown }>(`
        query RailwayBuildLogs {
          buildLogs(deploymentId: ${graphqlString(input.deploymentId)}, limit: ${limit}) {
            timestamp
            message
            severity
          }
        }
      `);

      return data.buildLogs;
    },

    async getDeploymentLogs(input) {
      const limit = capLimit(input.limit, config.logLimit, 1_000);
      const data = await requestGraphql<{ deploymentLogs: unknown }>(`
        query RailwayDeploymentLogs {
          deploymentLogs${graphqlFieldArgs({
            deploymentId: input.deploymentId,
            limit,
            filter: input.filter,
            startDate: input.startDate,
            endDate: input.endDate,
          })} {
            timestamp
            message
            severity
          }
        }
      `);

      return data.deploymentLogs;
    },

    async getEnvironmentLogs(input) {
      const environmentId = await resolveEnvironmentId(input?.environmentId);
      const limit = capLimit(input?.limit, config.logLimit, 1_000);
      const data = await requestGraphql<{ environmentLogs: unknown }>(`
        query RailwayEnvironmentLogs {
          environmentLogs${graphqlFieldArgs({ environmentId, filter: input?.filter })} {
            timestamp
            message
            severity
            tags {
              serviceId
              deploymentId
            }
          }
        }
      `);

      return limitArray(data.environmentLogs, limit);
    },

    async getHttpLogs(input) {
      const limit = capLimit(input.limit, config.logLimit, 1_000);
      const data = await requestGraphql<{ httpLogs: unknown }>(`
        query RailwayHttpLogs {
          httpLogs(deploymentId: ${graphqlString(input.deploymentId)}, limit: ${limit}) {
            timestamp
            requestId
            method
            path
            httpStatus
            totalDuration
            srcIp
          }
        }
      `);

      return data.httpLogs;
    },

    async listVariables(input) {
      const projectId = await resolveProjectId(input?.projectId);
      const environmentId = await resolveEnvironmentId(input?.environmentId);
      const data = await requestGraphql<{ variables: unknown }>(`
        query RailwayVariables {
          variables${graphqlFieldArgs({
            projectId,
            environmentId,
            serviceId: input?.serviceId ?? config.serviceId,
            unrendered: input?.unrendered,
          })}
        }
      `);

      return redactRailwayVariables(data.variables);
    },

    async listVariablesForServiceDeployment(input) {
      const projectId = await resolveProjectId(input.projectId);
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ variablesForServiceDeployment: unknown }>(`
        query RailwayVariablesForServiceDeployment {
          variablesForServiceDeployment(
            projectId: ${graphqlString(projectId)},
            environmentId: ${graphqlString(environmentId)},
            serviceId: ${graphqlString(input.serviceId)}
          )
        }
      `);

      return redactRailwayVariables(data.variablesForServiceDeployment);
    },

    async listDomains(input) {
      const projectId = await resolveProjectId(input.projectId);
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ domains: unknown }>(`
        query RailwayDomains {
          domains(
            projectId: ${graphqlString(projectId)}
            environmentId: ${graphqlString(environmentId)}
            serviceId: ${graphqlString(input.serviceId)}
          ) {
            serviceDomains {
              id
              domain
              suffix
              targetPort
            }
            customDomains {
              id
              domain
              status {
                dnsRecords {
                  hostlabel
                  requiredValue
                  currentValue
                  status
                }
              }
            }
          }
        }
      `);

      return data.domains;
    },

    async getCustomDomain(input) {
      const projectId = await resolveProjectId(input.projectId);
      const data = await requestGraphql<{ customDomain: unknown }>(`
        query RailwayCustomDomain {
          customDomain(id: ${graphqlString(input.customDomainId)}, projectId: ${graphqlString(projectId)}) {
            id
            domain
            status {
              dnsRecords {
                hostlabel
                requiredValue
                currentValue
                status
              }
              certificateStatus
            }
          }
        }
      `);

      return data.customDomain;
    },

    async checkCustomDomainAvailable(input) {
      const data = await requestGraphql<{ customDomainAvailable: unknown }>(`
        query RailwayCustomDomainAvailable {
          customDomainAvailable(domain: ${graphqlString(input.domain)}) {
            available
            message
          }
        }
      `);

      return data.customDomainAvailable;
    },

    async listTcpProxies(input) {
      const serviceId = resolveServiceId(input.serviceId);
      const environmentId = await resolveEnvironmentId(input.environmentId);
      const data = await requestGraphql<{ tcpProxies: unknown }>(`
        query RailwayTcpProxies {
          tcpProxies(serviceId: ${graphqlString(serviceId)}, environmentId: ${graphqlString(environmentId)}) {
            id
            domain
            proxyPort
            applicationPort
          }
        }
      `);

      return data.tcpProxies;
    },

    async listVolumes(input) {
      const projectId = await resolveProjectId(input.projectId);
      const data = await requestGraphql<{ project: { volumes?: unknown } | null }>(`
        query RailwayProjectVolumes {
          project(id: ${graphqlString(projectId)}) {
            volumes {
              edges {
                node {
                  id
                  name
                  createdAt
                }
              }
            }
          }
        }
      `);

      return data.project?.volumes ?? null;
    },

    async getVolumeInstance(input) {
      const data = await requestGraphql<{ volumeInstance: unknown }>(`
        query RailwayVolumeInstance {
          volumeInstance(id: ${graphqlString(input.volumeInstanceId)}) {
            id
            mountPath
            currentSizeMB
            state
            volume {
              id
              name
            }
            serviceInstance {
              serviceName
            }
          }
        }
      `);

      return data.volumeInstance;
    },

    async listVolumeBackups(input) {
      const data = await requestGraphql<{ volumeInstanceBackupList: unknown }>(`
        query RailwayVolumeBackups {
          volumeInstanceBackupList(volumeInstanceId: ${graphqlString(input.volumeInstanceId)}) {
            id
            name
            createdAt
            expiresAt
            usedMB
            referencedMB
          }
        }
      `);

      return data.volumeInstanceBackupList;
    },

    async listVolumeBackupSchedules(input) {
      const data = await requestGraphql<{ volumeInstanceBackupScheduleList: unknown }>(`
        query RailwayVolumeBackupSchedules {
          volumeInstanceBackupScheduleList(volumeInstanceId: ${graphqlString(input.volumeInstanceId)}) {
            id
            name
            cron
            kind
            retentionSeconds
            createdAt
          }
        }
      `);

      return data.volumeInstanceBackupScheduleList;
    },

    async healthCheck() {
      if (!isRailwayConfigured(config)) return false;

      if (config.tokenType === "project") {
        await this.getProjectToken();
      } else if (config.workspaceId) {
        await this.getWorkspace({});
      } else {
        await this.getAuthenticatedUser();
      }

      return true;
    },

    async close() {
      // Uses one-shot fetch calls; no persistent client to close.
    },
  };
}

export function redactRailwayVariables(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactRailwayVariables(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => {
        if (key === "name" || key === "key") {
          return [key, nestedValue];
        }

        if (!nestedValue || typeof nestedValue !== "object") {
          return [key, "[REDACTED]"];
        }

        return [key, redactRailwayVariables(nestedValue)];
      }),
    );
  }

  return value === null || value === undefined ? value : "[REDACTED]";
}

function capLimit(value: number | undefined, fallback: number, max: number) {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return Math.min(fallback, max);
  }

  return Math.min(Math.trunc(value), max);
}

function limitConnection(connection: RailwayConnection, limit: number) {
  if (!Array.isArray(connection.edges)) {
    return connection;
  }

  return {
    ...connection,
    edges: connection.edges.slice(0, limit),
  };
}

function limitArray(value: unknown, limit: number) {
  return Array.isArray(value) ? value.slice(0, limit) : value;
}

function graphqlFieldArgs(values: Record<string, GraphqlValue | undefined>) {
  const entries = Object.entries(values).filter((entry): entry is [string, GraphqlValue] => entry[1] !== undefined);

  if (entries.length === 0) return "";

  return `(${entries.map(([key, value]) => `${key}: ${graphqlValue(value)}`).join(", ")})`;
}

function graphqlInputObject(values: Record<string, GraphqlValue | undefined>) {
  const fields = Object.entries(values)
    .filter((entry): entry is [string, GraphqlValue] => entry[1] !== undefined)
    .map(([key, value]) => `${key}: ${graphqlValue(value)}`);

  return `{ ${fields.join(", ")} }`;
}

function graphqlValue(value: GraphqlValue): string {
  if (typeof value === "string") return graphqlString(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null) return "null";
  if (Array.isArray(value)) return `[${value.map((item) => graphqlValue(item)).join(", ")}]`;

  return graphqlInputObject(value);
}

function graphqlString(value: string) {
  return JSON.stringify(value);
}
