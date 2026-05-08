import { addHogqlLimitIfMissing, validateReadOnlyHogql } from "./hogql-policy.js";

export type PosthogQueryPolicyResult =
  | { isValid: true; query: Record<string, unknown> }
  | { isValid: false; error: string };

export function prepareReadOnlyPosthogQuery(
  query: Record<string, unknown>,
  hogqlLimit: number,
): PosthogQueryPolicyResult {
  if (typeof query.kind !== "string" || query.kind.trim().length === 0) {
    return { isValid: false, error: "PostHog query object must include a string kind." };
  }

  const prepared = prepareQueryValue(query, hogqlLimit);

  if (!prepared.isValid) {
    return prepared;
  }

  if (!isRecord(prepared.value)) {
    return { isValid: false, error: "PostHog query must be a JSON object." };
  }

  return { isValid: true, query: prepared.value };
}

function prepareQueryValue(
  value: unknown,
  hogqlLimit: number,
): { isValid: true; value: unknown } | { isValid: false; error: string } {
  if (Array.isArray(value)) {
    const output: unknown[] = [];

    for (const item of value) {
      const prepared = prepareQueryValue(item, hogqlLimit);

      if (!prepared.isValid) {
        return prepared;
      }

      output.push(prepared.value);
    }

    return { isValid: true, value: output };
  }

  if (!isRecord(value)) {
    return { isValid: true, value };
  }

  const output: Record<string, unknown> = {};

  for (const [key, childValue] of Object.entries(value)) {
    const prepared = prepareQueryValue(childValue, hogqlLimit);

    if (!prepared.isValid) {
      return prepared;
    }

    output[key] = prepared.value;
  }

  if (output.kind === "HogQLQuery") {
    if (typeof output.query !== "string" || output.query.trim().length === 0) {
      return { isValid: false, error: "HogQLQuery must include a non-empty query string." };
    }

    const validation = validateReadOnlyHogql(output.query);

    if (!validation.isValid) {
      return validation;
    }

    output.query = addHogqlLimitIfMissing(output.query, hogqlLimit);
  }

  return { isValid: true, value: output };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
