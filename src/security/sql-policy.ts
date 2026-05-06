const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "CREATE",
  "REPLACE",
  "GRANT",
  "REVOKE",
  "EXECUTE",
  "CALL",
  "MERGE",
  "UPSERT",
] as const;

export type SqlValidationResult =
  | { isValid: true }
  | { isValid: false; error: string };

export function validateReadOnlySql(query: string): SqlValidationResult {
  if (!query || typeof query !== "string") {
    return { isValid: false, error: "Query must be a non-empty string." };
  }

  const withoutComments = stripSqlComments(query.trim());
  const stripped = stripQuotedStrings(withoutComments);
  const normalized = stripped.toUpperCase();

  if (!/^\s*(SELECT|WITH|EXPLAIN)\b/i.test(stripped)) {
    return {
      isValid: false,
      error: "Query must start with SELECT, WITH, or EXPLAIN.",
    };
  }

  const withoutTrailingSemicolon = stripped.replace(/;\s*$/, "");
  if (withoutTrailingSemicolon.includes(";")) {
    return {
      isValid: false,
      error: "Multiple SQL statements are not allowed.",
    };
  }

  for (const keyword of FORBIDDEN_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`, "i").test(normalized)) {
      return {
        isValid: false,
        error: `Query contains forbidden keyword: ${keyword}.`,
      };
    }
  }

  return { isValid: true };
}

export function addLimitIfMissing(query: string, limit?: number) {
  const trimmed = query.trim().replace(/;\s*$/, "");

  if (!limit || hasLimitClause(trimmed)) {
    return trimmed;
  }

  return `${trimmed} LIMIT ${limit}`;
}

function hasLimitClause(query: string) {
  const stripped = stripQuotedStrings(stripSqlComments(query));
  return /\bLIMIT\b/i.test(stripped);
}

function stripSqlComments(query: string) {
  let output = "";
  let quote: "'" | '"' | "`" | null = null;

  for (let index = 0; index < query.length; index += 1) {
    const char = query[index];
    const next = query[index + 1];

    if (quote) {
      output += char;

      if (char === quote) {
        if ((quote === "'" || quote === '"' || quote === "`") && next === quote) {
          output += next;
          index += 1;
        } else {
          quote = null;
        }
      } else if (char === "\\" && next) {
        output += next;
        index += 1;
      }

      continue;
    }

    if (char === "'" || char === '"' || char === "`") {
      quote = char;
      output += char;
      continue;
    }

    if (char === "-" && next === "-") {
      while (index < query.length && query[index] !== "\n") {
        index += 1;
      }

      if (index < query.length) output += "\n";
      continue;
    }

    if (char === "/" && next === "*") {
      index += 2;
      while (index < query.length && !(query[index] === "*" && query[index + 1] === "/")) {
        index += 1;
      }
      index += 1;
      continue;
    }

    output += char;
  }

  return output;
}

function stripQuotedStrings(query: string) {
  return query
    .replace(/\$([A-Za-z_][A-Za-z0-9_]*)?\$[\s\S]*?\$\1\$/g, "$$")
    .replace(/'(?:''|\\.|[^'\\])*'/g, "''")
    .replace(/"(?:""|\\.|[^"\\])*"/g, '""')
    .replace(/`(?:``|\\.|[^`\\])*`/g, "``");
}
