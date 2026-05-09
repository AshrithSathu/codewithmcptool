const SECRET_KEY_PATTERN =
  /(?:secret|token|password|passwd|authorization|credential|api[_-]?key|private[_-]?key|client[_-]?secret|cookie|session)/i;

const SAFE_ANALYTICS_KEY_PATTERN = /^(sessions?|avg[_-]?session[_-]?duration|session[_-]?duration|bounce[_-]?rate|conversion[_-]?rate|revenue(?:[_-]?per[_-]?visitor)?|visitors?)$/i;

const SECRET_VALUE_PATTERNS: Array<[RegExp, string]> = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]"],
  [/\bConvex\s+[A-Za-z0-9:._|~+/=-]+/gi, "Convex [REDACTED]"],
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "sk-[REDACTED]"],
  [/\bph(?:c|x|p)_[A-Za-z0-9_-]{16,}\b/g, "ph_[REDACTED]"],
  [/\brailway_[A-Za-z0-9_-]{16,}\b/gi, "railway_[REDACTED]"],
  [/\bya29\.[A-Za-z0-9._-]+\b/g, "ya29.[REDACTED]"],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, "AIza[REDACTED]"],
  [/-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/g, "[REDACTED_PRIVATE_KEY]"],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED_JWT]"],
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@]+(@[^\s]+)\b/gi, "$1[REDACTED]$2"],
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
