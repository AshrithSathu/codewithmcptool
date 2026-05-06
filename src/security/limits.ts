export const DEFAULT_QUERY_MAX_LIMIT = 10_000;
export const DEFAULT_QUERY_TIMEOUT_MS = 30_000;
export const DEFAULT_PORT = 8080;

export function getQueryMaxLimit() {
  return readPositiveIntegerEnv("QUERY_MAX_LIMIT", DEFAULT_QUERY_MAX_LIMIT);
}

export function getQueryTimeoutMs() {
  return readPositiveIntegerEnv("QUERY_TIMEOUT_MS", DEFAULT_QUERY_TIMEOUT_MS);
}

export function getPort() {
  return readPositiveIntegerEnv("PORT", DEFAULT_PORT);
}

export function capQueryLimit(limit: number | undefined, maxLimit = getQueryMaxLimit()) {
  if (!limit || !Number.isFinite(limit)) return maxLimit;
  return Math.min(Math.max(1, Math.trunc(limit)), maxLimit);
}

function readPositiveIntegerEnv(name: string, fallback: number) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
