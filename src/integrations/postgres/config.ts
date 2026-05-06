import { getQueryTimeoutMs } from "../../security/limits.js";

export interface PostgresConfig {
  connectionString?: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
  maxConnections: number;
  queryTimeoutMs: number;
}

export function loadPostgresConfig(): PostgresConfig {
  return {
    connectionString:
      process.env.POSTGRES_URL?.trim() || process.env.DATABASE_URL?.trim() || undefined,
    host: process.env.POSTGRES_HOST?.trim() ?? "",
    port: readIntegerEnv("POSTGRES_PORT", 5432),
    database: process.env.POSTGRES_DATABASE?.trim() ?? "",
    user: process.env.POSTGRES_USER?.trim() ?? "",
    password: process.env.POSTGRES_PASSWORD ?? "",
    ssl: process.env.POSTGRES_SSL === "true",
    maxConnections: readIntegerEnv("POSTGRES_MAX_CONNECTIONS", 10),
    queryTimeoutMs: getQueryTimeoutMs(),
  };
}

export function isPostgresConfigured(config: PostgresConfig) {
  return Boolean(config.connectionString || (config.host && config.database && config.user));
}

function readIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
