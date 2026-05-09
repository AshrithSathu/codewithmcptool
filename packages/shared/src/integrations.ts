export type IntegrationId =
  | "postgres"
  | "mysql"
  | "convex"
  | "posthog"
  | "redis"
  | "mongodb"
  | "sentry"
  | "railway"
  | "supabase"
  | "datadog"
  | "gcp-logging";

export type IntegrationHeader = {
  name: string;
  placeholder: string;
  required?: boolean;
  requiredForAuthOptions?: string[];
  secret?: boolean;
  includeInInstallConfig?: boolean;
  authOptionIds?: string[];
  description: string;
};

export type IntegrationAuthOption = {
  id: string;
  name: string;
  description: string;
};

export type IntegrationAuthSelections = Partial<Record<IntegrationId, string>>;

export type IntegrationCatalogItem = {
  id: IntegrationId;
  name: string;
  shortName: string;
  description: string;
  accent: string;
  headers: IntegrationHeader[];
  authOptions?: IntegrationAuthOption[];
  setupSteps: string[];
  scopes?: string[];
};

export const integrationCatalog: IntegrationCatalogItem[] = [
  {
    id: "postgres",
    name: "PostgreSQL",
    shortName: "PG",
    description: "Analyze production queries and inspect schema relationships.",
    accent: "from-sky-500 to-blue-600",
    authOptions: [
      {
        id: "connection-url",
        name: "Connection URL",
        description: "Use X-Postgres-Url. Best when your database provider gives you one read-only connection string.",
      },
      {
        id: "connection-fields",
        name: "Individual connection fields",
        description: "Use host, port, database, user, password, and SSL headers when you do not want to paste a single URL.",
      },
    ],
    headers: [
      {
        name: "X-Postgres-Url",
        placeholder: "postgresql://readonly_user:PASSWORD@HOST:5432/DB?sslmode=require",
        required: true,
        secret: true,
        authOptionIds: ["connection-url"],
        description: "A read-only Postgres connection URL.",
      },
      {
        name: "X-Postgres-Host",
        placeholder: "db.example.com",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "Postgres host name.",
      },
      {
        name: "X-Postgres-Port",
        placeholder: "5432",
        authOptionIds: ["connection-fields"],
        description: "Postgres port. Defaults to 5432.",
      },
      {
        name: "X-Postgres-Database",
        placeholder: "app",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "Postgres database name.",
      },
      {
        name: "X-Postgres-User",
        placeholder: "readonly_user",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "Read-only Postgres user.",
      },
      {
        name: "X-Postgres-Password",
        placeholder: "PASSWORD",
        secret: true,
        includeInInstallConfig: true,
        authOptionIds: ["connection-fields"],
        description: "Postgres password. Optional only for passwordless databases.",
      },
      {
        name: "X-Postgres-SSL",
        placeholder: "true",
        authOptionIds: ["connection-fields"],
        description: "Set to true for TLS connections.",
      },
    ],
    setupSteps: [
      "Create a read-only database user or use a read replica.",
      "Copy the connection string from your database provider.",
      "Put the connection string in your local MCP client config as X-Postgres-Url.",
    ],
  },
  {
    id: "supabase",
    name: "Supabase",
    shortName: "SB",
    description: "Read production tables and inspect schema relationships.",
    accent: "from-emerald-500 to-green-600",
    headers: [
      {
        name: "X-Postgres-Url",
        placeholder: "postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres?sslmode=require",
        required: true,
        secret: true,
        description: "A read-only Supabase Postgres connection string from Project Settings > Database.",
      },
    ],
    setupSteps: [
      "Open your Supabase project > Project Settings > Database.",
      "Create a read-only role or use the connection pooler URL.",
      "Paste it as X-Postgres-Url in your MCP client config.",
    ],
  },
  {
    id: "mysql",
    name: "MySQL",
    shortName: "MY",
    description: "Run safe read-only queries against production data.",
    accent: "from-orange-500 to-amber-500",
    authOptions: [
      {
        id: "connection-url",
        name: "Connection URL",
        description: "Use X-MySQL-Url. Best when your database provider gives you one read-only connection string.",
      },
      {
        id: "connection-fields",
        name: "Individual connection fields",
        description: "Use host, port, database, user, password, and SSL headers when you do not want to paste a single URL.",
      },
    ],
    headers: [
      {
        name: "X-MySQL-Url",
        placeholder: "mysql://readonly_user:PASSWORD@HOST:3306/DB",
        required: true,
        secret: true,
        authOptionIds: ["connection-url"],
        description: "A read-only MySQL connection URL.",
      },
      {
        name: "X-MySQL-Host",
        placeholder: "db.example.com",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "MySQL host name.",
      },
      {
        name: "X-MySQL-Port",
        placeholder: "3306",
        authOptionIds: ["connection-fields"],
        description: "MySQL port. Defaults to 3306.",
      },
      {
        name: "X-MySQL-Database",
        placeholder: "app",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "MySQL database name.",
      },
      {
        name: "X-MySQL-User",
        placeholder: "readonly_user",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "Read-only MySQL user.",
      },
      {
        name: "X-MySQL-Password",
        placeholder: "PASSWORD",
        secret: true,
        includeInInstallConfig: true,
        authOptionIds: ["connection-fields"],
        description: "MySQL password. Optional only for passwordless databases.",
      },
      {
        name: "X-MySQL-SSL",
        placeholder: "true",
        authOptionIds: ["connection-fields"],
        description: "Set to true for TLS connections.",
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
    description: "Inspect cache behavior and debug production state.",
    accent: "from-red-500 to-rose-600",
    authOptions: [
      {
        id: "connection-url",
        name: "Connection URL",
        description: "Use X-Redis-Url. Best for managed Redis providers and TLS URLs such as rediss://.",
      },
      {
        id: "connection-fields",
        name: "Individual connection fields",
        description: "Use host, port, username, password, database, and TLS headers when you do not want to paste a single URL.",
      },
    ],
    headers: [
      {
        name: "X-Redis-Url",
        placeholder: "rediss://readonly_user:PASSWORD@HOST:6379/0",
        required: true,
        secret: true,
        authOptionIds: ["connection-url"],
        description: "A Redis URL, preferably using read-only ACL credentials.",
      },
      {
        name: "X-Redis-Host",
        placeholder: "redis.example.com",
        required: true,
        authOptionIds: ["connection-fields"],
        description: "Redis host name.",
      },
      {
        name: "X-Redis-Port",
        placeholder: "6379",
        authOptionIds: ["connection-fields"],
        description: "Redis port. Defaults to 6379.",
      },
      {
        name: "X-Redis-Username",
        placeholder: "readonly_user",
        authOptionIds: ["connection-fields"],
        description: "Optional Redis ACL username.",
      },
      {
        name: "X-Redis-Password",
        placeholder: "PASSWORD",
        secret: true,
        includeInInstallConfig: true,
        authOptionIds: ["connection-fields"],
        description: "Optional Redis password or ACL token.",
      },
      {
        name: "X-Redis-Database",
        placeholder: "0",
        authOptionIds: ["connection-fields"],
        description: "Optional Redis database number.",
      },
      {
        name: "X-Redis-TLS",
        placeholder: "true",
        authOptionIds: ["connection-fields"],
        description: "Set to true to use TLS when not passing X-Redis-Url.",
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
    description: "Read collections and documents with safe query limits.",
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
    description: "Inspect deployment data and call safe read paths.",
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
    description: "Inspect analytics events and user behavior.",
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
    description: "Trace production errors and correlate failing requests.",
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
    id: "datadog",
    name: "Datadog",
    shortName: "DD",
    description: "Search APM traces, metrics, and host telemetry.",
    accent: "from-fuchsia-500 to-purple-600",
    headers: [
      {
        name: "X-Datadog-Api-Key",
        placeholder: "dd_api_...",
        required: true,
        secret: true,
        description: "A Datadog API key with read access.",
      },
      {
        name: "X-Datadog-App-Key",
        placeholder: "dd_app_...",
        required: true,
        secret: true,
        description: "A Datadog application key scoped to read-only roles.",
      },
      {
        name: "X-Datadog-Site",
        placeholder: "datadoghq.com",
        description: "Use datadoghq.eu or your regional site if applicable.",
      },
    ],
    setupSteps: [
      "Create a read-only Datadog API key in Organization Settings > API Keys.",
      "Create an application key scoped to read-only roles.",
      "Paste both into your local MCP client config.",
    ],
    scopes: ["logs_read_data", "metrics_read", "apm_read"],
  },
  {
    id: "railway",
    name: "Railway",
    shortName: "RW",
    description: "Inspect deployments, services, logs, and variables.",
    accent: "from-zinc-700 to-zinc-950",
    authOptions: [
      {
        id: "account-token",
        name: "Account, workspace, or OAuth token",
        description: "Use X-Railway-Token. Best when the token can read multiple projects or a workspace.",
      },
      {
        id: "project-token",
        name: "Project token",
        description: "Use X-Railway-Project-Token. Best for a single project/environment and sent with Railway's Project-Access-Token header.",
      },
    ],
    headers: [
      {
        name: "X-Railway-Token",
        placeholder: "railway_...",
        required: true,
        secret: true,
        authOptionIds: ["account-token"],
        description: "A Railway account, workspace, or OAuth token with read access.",
      },
      {
        name: "X-Railway-Project-Token",
        placeholder: "project-token",
        required: true,
        secret: true,
        authOptionIds: ["project-token"],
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
    description: "Search GCP logs and inspect Cloud Logging resources.",
    accent: "from-blue-500 to-cyan-500",
    authOptions: [
      {
        id: "access-token",
        name: "Short-lived OAuth access token",
        description: "Use X-GCP-Access-Token. Fastest setup if you can generate a temporary token locally.",
      },
      {
        id: "service-account",
        name: "Service account JSON key",
        description: "Use X-GCP-Logging-Service-Account-Key-Base64. The key stays in your local MCP client config and mints short-lived tokens per request.",
      },
    ],
    headers: [
      {
        name: "X-GCP-Project-Id",
        placeholder: "my-gcp-project",
        requiredForAuthOptions: ["access-token"],
        description: "Default Google Cloud project ID for Logging reads.",
      },
      {
        name: "X-GCP-Access-Token",
        placeholder: "ya29...",
        required: true,
        secret: true,
        authOptionIds: ["access-token"],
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
        required: true,
        secret: true,
        authOptionIds: ["service-account"],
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
];

export function getIntegrationById(id: IntegrationId) {
  return integrationCatalog.find((integration) => integration.id === id);
}

export function getSelectedAuthOptionId(
  integration: IntegrationCatalogItem,
  selectedAuthOptions: IntegrationAuthSelections | undefined,
) {
  const selectedAuthOptionId = selectedAuthOptions?.[integration.id];
  const selectedAuthOption = integration.authOptions?.find((option) => option.id === selectedAuthOptionId);

  return selectedAuthOption?.id ?? integration.authOptions?.[0]?.id;
}

export function getHeadersForAuthOption(
  integration: IntegrationCatalogItem,
  authOptionId: string | undefined,
) {
  return integration.headers.filter((header) => {
    if (!header.authOptionIds) return true;
    if (!authOptionId) return false;

    return header.authOptionIds.includes(authOptionId);
  });
}

export function isHeaderRequiredForAuthOption(
  header: IntegrationHeader,
  authOptionId: string | undefined,
) {
  return Boolean(
    header.required ||
      (authOptionId && header.requiredForAuthOptions?.includes(authOptionId)),
  );
}
