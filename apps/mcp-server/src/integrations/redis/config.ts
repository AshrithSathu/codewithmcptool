import {
  getHeader,
  readHeaderBoolean,
  readHeaderInteger,
  type HeaderRecord,
} from "../../server/request-context.js";

export interface RedisConfig {
  url?: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  database?: number;
  tls: boolean;
  connectTimeoutMs: number;
}

export function loadRedisConfig(): RedisConfig {
  return {
    url: process.env.REDIS_URL?.trim() || undefined,
    host: process.env.REDIS_HOST?.trim() ?? "",
    port: readPositiveIntegerEnv("REDIS_PORT", 6379),
    username: process.env.REDIS_USERNAME?.trim() || undefined,
    password: process.env.REDIS_PASSWORD?.trim() || undefined,
    database: readOptionalNonNegativeIntegerEnv("REDIS_DATABASE"),
    tls: process.env.REDIS_TLS === "true",
    connectTimeoutMs: readPositiveIntegerEnv("REDIS_CONNECT_TIMEOUT_MS", 10_000, 60_000),
  };
}

export function loadRedisConfigFromHeaders(headers: HeaderRecord | undefined): RedisConfig {
  const envConfig = loadRedisConfig();

  return {
    url: getHeader(headers, "x-redis-url") || envConfig.url,
    host: getHeader(headers, "x-redis-host") ?? envConfig.host,
    port: readHeaderInteger(headers, "x-redis-port", envConfig.port),
    username: getHeader(headers, "x-redis-username") ?? envConfig.username,
    password: getHeader(headers, "x-redis-password") ?? envConfig.password,
    database: readRedisDatabase(headers, envConfig.database),
    tls: readHeaderBoolean(headers, "x-redis-tls", envConfig.tls),
    connectTimeoutMs: readHeaderInteger(
      headers,
      "x-redis-connect-timeout-ms",
      envConfig.connectTimeoutMs,
      60_000,
    ),
  };
}

export function isRedisConfigured(config: RedisConfig) {
  return Boolean(config.url || config.host);
}

export function buildRedisUrl(config: RedisConfig) {
  if (config.url) return config.url;

  const url = new URL(`${config.tls ? "rediss" : "redis"}://${config.host}`);
  url.port = String(config.port);

  if (config.username) {
    url.username = config.username;
  }

  if (config.password) {
    url.password = config.password;
  }

  if (config.database !== undefined) {
    url.pathname = `/${config.database}`;
  }

  return url.toString();
}

function readRedisDatabase(headers: HeaderRecord | undefined, fallback: number | undefined) {
  const rawValue = getHeader(headers, "x-redis-database");

  if (rawValue === undefined) return fallback;

  const value = Number.parseInt(rawValue, 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function readPositiveIntegerEnv(name: string, fallback: number, max?: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  const normalizedValue = Number.isFinite(value) && value > 0 ? value : fallback;

  return max ? Math.min(normalizedValue, max) : normalizedValue;
}

function readOptionalNonNegativeIntegerEnv(name: string) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}
