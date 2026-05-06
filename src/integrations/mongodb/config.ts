import { getHeader, readHeaderInteger, type HeaderRecord } from "../../server/request-context.js";

export interface MongodbConfig {
  uri?: string;
  database: string;
  maxDocuments: number;
  queryTimeoutMs: number;
  connectTimeoutMs: number;
  maxPoolSize: number;
}

export function loadMongodbConfig(): MongodbConfig {
  return {
    uri: process.env.MONGODB_URI?.trim() || undefined,
    database: process.env.MONGODB_DATABASE?.trim() ?? "",
    maxDocuments: readPositiveIntegerEnv("MONGODB_MAX_DOCUMENTS", 100, 1_000),
    queryTimeoutMs: readPositiveIntegerEnv("MONGODB_QUERY_TIMEOUT_MS", 30_000, 60_000),
    connectTimeoutMs: readPositiveIntegerEnv("MONGODB_CONNECT_TIMEOUT_MS", 10_000, 60_000),
    maxPoolSize: readPositiveIntegerEnv("MONGODB_MAX_POOL_SIZE", 10, 100),
  };
}

export function loadMongodbConfigFromHeaders(headers: HeaderRecord | undefined): MongodbConfig {
  const envConfig = loadMongodbConfig();

  return {
    uri: getHeader(headers, "x-mongodb-uri") || envConfig.uri,
    database: getHeader(headers, "x-mongodb-database") ?? envConfig.database,
    maxDocuments: readHeaderInteger(
      headers,
      "x-mongodb-max-documents",
      envConfig.maxDocuments,
      1_000,
    ),
    queryTimeoutMs: readHeaderInteger(
      headers,
      "x-mongodb-query-timeout-ms",
      envConfig.queryTimeoutMs,
      60_000,
    ),
    connectTimeoutMs: readHeaderInteger(
      headers,
      "x-mongodb-connect-timeout-ms",
      envConfig.connectTimeoutMs,
      60_000,
    ),
    maxPoolSize: readHeaderInteger(
      headers,
      "x-mongodb-max-pool-size",
      envConfig.maxPoolSize,
      100,
    ),
  };
}

export function isMongodbConfigured(config: MongodbConfig) {
  return Boolean(config.uri && config.database);
}

function readPositiveIntegerEnv(name: string, fallback: number, max?: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  const normalizedValue = Number.isFinite(value) && value > 0 ? value : fallback;

  return max ? Math.min(normalizedValue, max) : normalizedValue;
}
