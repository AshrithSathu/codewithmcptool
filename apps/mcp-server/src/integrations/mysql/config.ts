import { getQueryTimeoutMs } from "../../security/limits.js";
import {
  getHeader,
  readHeaderBoolean,
  readHeaderInteger,
  type HeaderRecord,
} from "../../server/request-context.js";

export interface MysqlConfig {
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

export function loadMysqlConfig(): MysqlConfig {
  return {
    connectionString: process.env.MYSQL_URL?.trim() || undefined,
    host: process.env.MYSQL_HOST?.trim() ?? "",
    port: readIntegerEnv("MYSQL_PORT", 3306),
    database: process.env.MYSQL_DATABASE?.trim() ?? "",
    user: process.env.MYSQL_USER?.trim() ?? "",
    password: process.env.MYSQL_PASSWORD ?? "",
    ssl: process.env.MYSQL_SSL === "true",
    maxConnections: readIntegerEnv("MYSQL_MAX_CONNECTIONS", 10),
    queryTimeoutMs: getQueryTimeoutMs(),
  };
}

export function loadMysqlConfigFromHeaders(headers: HeaderRecord | undefined): MysqlConfig {
  const envConfig = loadMysqlConfig();

  return {
    connectionString: getHeader(headers, "x-mysql-url") || envConfig.connectionString,
    host: getHeader(headers, "x-mysql-host") ?? envConfig.host,
    port: readHeaderInteger(headers, "x-mysql-port", envConfig.port),
    database: getHeader(headers, "x-mysql-database") ?? envConfig.database,
    user: getHeader(headers, "x-mysql-user") ?? envConfig.user,
    password: getHeader(headers, "x-mysql-password") ?? envConfig.password,
    ssl: readHeaderBoolean(headers, "x-mysql-ssl", envConfig.ssl),
    maxConnections: readHeaderInteger(headers, "x-mysql-max-connections", envConfig.maxConnections),
    queryTimeoutMs: readHeaderInteger(headers, "x-query-timeout-ms", envConfig.queryTimeoutMs, 60_000),
  };
}

export function isMysqlConfigured(config: MysqlConfig) {
  return Boolean(config.connectionString || (config.host && config.database && config.user));
}

function readIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
