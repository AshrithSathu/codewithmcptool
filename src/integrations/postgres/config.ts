import { getQueryTimeoutMs } from "../../security/limits.js";
import {
  getHeader,
  readHeaderBoolean,
  readHeaderInteger,
  type HeaderRecord,
} from "../../server/request-context.js";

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

export function loadPostgresConfigFromHeaders(headers: HeaderRecord | undefined): PostgresConfig {
  const envConfig = loadPostgresConfig();

  return {
    connectionString: getHeader(headers, "x-postgres-url") || envConfig.connectionString,
    host: getHeader(headers, "x-postgres-host") ?? envConfig.host,
    port: readHeaderInteger(headers, "x-postgres-port", envConfig.port),
    database: getHeader(headers, "x-postgres-database") ?? envConfig.database,
    user: getHeader(headers, "x-postgres-user") ?? envConfig.user,
    password: getHeader(headers, "x-postgres-password") ?? envConfig.password,
    ssl: readHeaderBoolean(headers, "x-postgres-ssl", envConfig.ssl),
    maxConnections: readHeaderInteger(headers, "x-postgres-max-connections", envConfig.maxConnections),
    queryTimeoutMs: readHeaderInteger(headers, "x-query-timeout-ms", envConfig.queryTimeoutMs, 60_000),
  };
}

export function isPostgresConfigured(config: PostgresConfig) {
  return Boolean(config.connectionString || (config.host && config.database && config.user));
}

function readIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
