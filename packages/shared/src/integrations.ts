export type IntegrationId =
  | "postgres"
  | "mysql"
  | "convex"
  | "posthog"
  | "redis"
  | "mongodb"
  | "sentry"
  | "railway"
  | "gcp-logging";

export type IntegrationHeader = {
  name: string;
  placeholder: string;
  required?: boolean;
  secret?: boolean;
  includeInInstallConfig?: boolean;
  description: string;
};

export type IntegrationCatalogItem = {
  id: IntegrationId;
  name: string;
  shortName: string;
  description: string;
  accent: string;
  headers: IntegrationHeader[];
  setupSteps: string[];
  scopes?: string[];
};

export const integrationCatalog = [
  {
    id: "postgres",
    name: "Postgres",
    shortName: "PG",
    description: "Read-only SQL access for app data, analytics, and operational debugging.",
    accent: "from-sky-500 to-blue-600",
    headers: [
      {
        name: "X-Postgres-Url",
        placeholder: "postgresql://readonly_user:PASSWORD@HOST:5432/DB?sslmode=require",
        required: true,
        secret: true,
        description: "A read-only Postgres connection URL.",
      },
    ],
    setupSteps: [
      "Create a read-only database user or use a read replica.",
      "Copy the connection string from your database provider.",
      "Put the connection string in your local MCP client config as X-Postgres-Url.",
    ],
  },
  {
    id: "mysql",
    name: "MySQL",
    shortName: "MY",
    description: "Safe read-only MySQL queries with automatic statement policy checks.",
    accent: "from-orange-500 to-amber-500",
    headers: [
      {
        name: "X-MySQL-Url",
        placeholder: "mysql://readonly_user:PASSWORD@HOST:3306/DB",
        required: true,
        secret: true,
        description: "A read-only MySQL connection URL.",
      },
    ],
    setupSteps: [
      "Create a read-only MySQL user with SELECT-only permissions.",
      "Copy the connection URL from your database provider.",
      "Put the connection URL in your local MCP client config as X-MySQL-Url.",
    ],
  },
  {
    id: "redis",
    name: "Redis",
    shortName: "RD",
    description: "Inspect keys and values through a read-only Redis command allowlist.",
    accent: "from-red-500 to-rose-600",
    headers: [
      {
        name: "X-Redis-Url",
        placeholder: "rediss://readonly_user:PASSWORD@HOST:6379/0",
        required: true,
        secret: true,
        description: "A Redis URL, preferably using read-only ACL credentials.",
      },
    ],
    setupSteps: [
      "Create a Redis ACL user with read-only permissions when your provider supports it.",
      "Use rediss:// for TLS-enabled providers.",
      "Put the Redis URL in your local MCP client config as X-Redis-Url.",
    ],
  },
  {
    id: "mongodb",
    name: "MongoDB",
    shortName: "MDB",
    description: "Read documents and collection metadata with conservative query limits.",
    accent: "from-emerald-500 to-green-600",
    headers: [
      {
        name: "X-MongoDB-Uri",
        placeholder: "mongodb+srv://readonly_user:PASSWORD@cluster.mongodb.net/app?retryWrites=false",
        required: true,
        secret: true,
        description: "A read-only MongoDB URI.",
      },
      {
        name: "X-MongoDB-Database",
        placeholder: "app",
        required: true,
        description: "The database name to inspect.",
      },
    ],
    setupSteps: [
      "Create a read-only database user in MongoDB Atlas or your provider.",
      "Copy the URI and database name.",
      "Put both values in your local MCP client config as X-MongoDB-Uri and X-MongoDB-Database.",
    ],
  },
  {
    id: "convex",
    name: "Convex",
    shortName: "CX",
    description: "Inspect Convex deployment data and call safe read paths from your project.",
    accent: "from-violet-500 to-fuchsia-600",
    headers: [
      {
        name: "X-Convex-Url",
        placeholder: "https://your-deployment.convex.cloud",
        required: true,
        description: "Your Convex deployment URL.",
      },
      {
        name: "X-Convex-Deploy-Key",
        placeholder: "prod:your-deployment|...",
        required: true,
        secret: true,
        description: "A Convex deploy/admin key for read-only inspection tools.",
      },
    ],
    setupSteps: [
      "Open Convex Dashboard and select the deployment.",
      "Copy the deployment URL and deploy key from deployment settings.",
      "Put both values in your local MCP client config.",
    ],
  },
  {
    id: "posthog",
    name: "PostHog",
    shortName: "PH",
    description: "Run read-only analytics queries and inspect common project resources.",
    accent: "from-yellow-400 to-orange-500",
    headers: [
      {
        name: "X-PostHog-Project-Id",
        placeholder: "12345",
        required: true,
        description: "Your PostHog project ID.",
      },
      {
        name: "X-PostHog-Personal-Api-Key",
        placeholder: "phx_...",
        required: true,
        secret: true,
        description: "A personal API key with read scopes.",
      },
      {
        name: "X-PostHog-Host",
        placeholder: "https://us.posthog.com",
        description: "Use https://eu.posthog.com for EU cloud.",
      },
    ],
    setupSteps: [
      "Find Project ID in PostHog Project settings > Variables.",
      "Create a personal API key from User settings > Personal API keys.",
      "Grant the minimum read permissions needed, then add the headers locally.",
    ],
    scopes: ["Query Read", "Project Read"],
  },
  {
    id: "sentry",
    name: "Sentry",
    shortName: "SE",
    description: "Inspect orgs, projects, issues, events, releases, and Sentry docs.",
    accent: "from-purple-500 to-indigo-600",
    headers: [
      {
        name: "X-Sentry-Access-Token",
        placeholder: "sntrys_...",
        required: true,
        secret: true,
        description: "A Sentry token with read-only scopes.",
      },
      {
        name: "X-Sentry-Organization",
        placeholder: "your-sentry-org-slug",
        required: true,
        description: "Your Sentry organization slug.",
      },
      {
        name: "X-Sentry-Api-Base",
        placeholder: "https://sentry.io",
        description: "Only change this for known regional/self-hosted endpoints.",
      },
    ],
    setupSteps: [
      "Create an internal integration or auth token in Sentry.",
      "Grant read scopes only: org:read, project:read, team:read, event:read.",
      "Copy the token and organization slug into your local MCP client config.",
    ],
    scopes: ["org:read", "project:read", "team:read", "event:read"],
  },
  {
    id: "railway",
    name: "Railway",
    shortName: "RW",
    description: "Inspect Railway projects, services, deployments, logs, variables, domains, and volumes.",
    accent: "from-zinc-700 to-zinc-950",
    headers: [
      {
        name: "X-Railway-Token",
        placeholder: "railway_...",
        required: true,
        secret: true,
        description: "A Railway account, workspace, or OAuth token with read access.",
      },
      {
        name: "X-Railway-Project-Token",
        placeholder: "project-token",
        secret: true,
        includeInInstallConfig: true,
        description: "Use this instead for Railway project tokens.",
      },
      {
        name: "X-Railway-Project-Id",
        placeholder: "project-id",
        description: "Default Railway project ID for project-scoped tools.",
      },
      {
        name: "X-Railway-Environment-Id",
        placeholder: "environment-id",
        description: "Default Railway environment ID for deployment, log, and variable tools.",
      },
      {
        name: "X-Railway-Service-Id",
        placeholder: "service-id",
        description: "Optional default Railway service ID for service-scoped reads.",
      },
    ],
    setupSteps: [
      "Create a Railway token with the smallest scope that fits your use case.",
      "Use X-Railway-Project-Token for project tokens; use X-Railway-Token for account, workspace, or OAuth tokens.",
      "Copy any default project, environment, or service IDs into your local MCP client config.",
    ],
    scopes: ["Read projects", "Read deployments", "Read logs", "Read variables"],
  },
  {
    id: "gcp-logging",
    name: "Google Cloud Logging",
    shortName: "GCL",
    description: "Search GCP logs and inspect Cloud Logging buckets, views, log names, metrics, and resource descriptors.",
    accent: "from-blue-500 to-cyan-500",
    headers: [
      {
        name: "X-GCP-Project-Id",
        placeholder: "my-gcp-project",
        required: true,
        description: "Default Google Cloud project ID for Logging reads.",
      },
      {
        name: "X-GCP-Access-Token",
        placeholder: "ya29...",
        required: true,
        secret: true,
        description: "Short-lived OAuth access token with Cloud Logging read scope.",
      },
      {
        name: "X-GCP-Logging-Location",
        placeholder: "global",
        description: "Bucket location for bucket/view tools. Use '-' only when listing buckets across all locations.",
      },
      {
        name: "X-GCP-Logging-Service-Account-Key-Base64",
        placeholder: "base64-service-account-json",
        secret: true,
        includeInInstallConfig: true,
        description: "Optional alternative to X-GCP-Access-Token: base64-encoded service account JSON kept in your local MCP config.",
      },
    ],
    setupSteps: [
      "Enable the Cloud Logging API for the project.",
      "Grant the principal Logs Viewer (roles/logging.viewer), or Private Logs Viewer only when private/audit logs are required.",
      "Pass either a short-lived OAuth token as X-GCP-Access-Token or a local service-account key header from your MCP client config.",
    ],
    scopes: ["logging.read OAuth scope", "roles/logging.viewer"],
  },
] satisfies IntegrationCatalogItem[];

export function getIntegrationById(id: IntegrationId) {
  return integrationCatalog.find((integration) => integration.id === id);
}
