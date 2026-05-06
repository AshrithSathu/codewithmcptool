import { getQueryTimeoutMs } from "../../security/limits.js";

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

export function isMysqlConfigured(config: MysqlConfig) {
  return Boolean(config.connectionString || (config.host && config.database && config.user));
}

function readIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
