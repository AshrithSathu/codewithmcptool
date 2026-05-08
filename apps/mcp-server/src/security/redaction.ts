const SECRET_KEY_PATTERN =
  /(?:secret|token|password|passwd|authorization|credential|api[_-]?key|private[_-]?key|client[_-]?secret|cookie|session)/i;

const SAFE_ANALYTICS_KEY_PATTERN = /^(sessions?|avg[_-]?session[_-]?duration|session[_-]?duration|bounce[_-]?rate|conversion[_-]?rate|revenue(?:[_-]?per[_-]?visitor)?|visitors?)$/i;

const SECRET_VALUE_PATTERNS: Array<[RegExp, string]> = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]"],
  [/\bConvex\s+[A-Za-z0-9:._|~+/=-]+/gi, "Convex [REDACTED]"],
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "sk-[REDACTED]"],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED_JWT]"],
];

export function redactSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    return redactString(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item));
  }

  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      result[key] = SECRET_KEY_PATTERN.test(key) && !SAFE_ANALYTICS_KEY_PATTERN.test(key)
        ? "[REDACTED]"
        : redactSecrets(nestedValue);
    }

    return result;
  }

  return value;
}

function redactString(value: string) {
  return SECRET_VALUE_PATTERNS.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    value,
  );
}
