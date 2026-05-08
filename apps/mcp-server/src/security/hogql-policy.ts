import { addLimitIfMissing, validateReadOnlySql } from "./sql-policy.js";

export function validateReadOnlyHogql(query: string) {
  const validation = validateReadOnlySql(query, "hogql");

  if (!validation.isValid) {
    return validation;
  }

  if (/\bOFFSET\b/i.test(stripQuotedStrings(stripSqlComments(query)))) {
    return {
      isValid: false as const,
      error: "OFFSET is not supported for PostHog API queries. Use keyset pagination instead.",
    };
  }

  return { isValid: true as const };
}

export function addHogqlLimitIfMissing(query: string, limit: number) {
  return addLimitIfMissing(query, limit);
}

function stripSqlComments(query: string) {
  return query.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripQuotedStrings(query: string) {
  return query
    .replace(/\$([A-Za-z_][A-Za-z0-9_]*)?\$[\s\S]*?\$\1\$/g, "$$")
    .replace(/'(?:''|\\.|[^'\\])*'/g, "''")
    .replace(/"(?:""|\\.|[^"\\])*"/g, '""')
    .replace(/`(?:``|\\.|[^`\\])*`/g, "``");
}
