export type IntegrationId =
  | "postgres"
  | "mysql"
  | "convex"
  | "posthog"
  | "redis"
  | "mongodb"
  | "datafast"
  | "sentry";

export type IntegrationHeader = {
  name: string;
  placeholder: string;
  required?: boolean;
  secret?: boolean;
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
    id: "datafast",
    name: "DataFast",
    shortName: "DF",
    description: "Read DataFast analytics, revenue, funnels, and website metrics.",
    accent: "from-cyan-400 to-teal-500",
    headers: [
      {
        name: "X-DataFast-Token",
        placeholder: "dft_...",
        required: true,
        secret: true,
        description: "A DataFast token with analytics read access.",
      },
      {
        name: "X-DataFast-Website-Id",
        placeholder: "your_website_id",
        required: true,
        description: "The website ID to query.",
      },
    ],
    setupSteps: [
      "Create a DataFast token with analytics:read and websites:read where possible.",
      "Copy the website ID from your DataFast dashboard.",
      "Add both values to your local MCP client config.",
    ],
    scopes: ["analytics:read", "websites:read"],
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
] satisfies IntegrationCatalogItem[];

export function getIntegrationById(id: IntegrationId) {
  return integrationCatalog.find((integration) => integration.id === id);
}
