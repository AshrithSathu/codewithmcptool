export const SQL_ALLOWED_START_KEYWORDS = ["SELECT", "WITH", "EXPLAIN"] as const;

export const SQL_FORBIDDEN_KEYWORDS = [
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

export const SQL_FORBIDDEN_KEYWORD_SET = new Set<string>(SQL_FORBIDDEN_KEYWORDS);
export const SQL_ALLOWED_START_KEYWORD_SET = new Set<string>(SQL_ALLOWED_START_KEYWORDS);

export type SqlDialect = "generic" | "postgres" | "mysql" | "hogql";

export interface SqlDialectPolicy {
  allowedStartKeywords: ReadonlySet<string>;
  forbiddenKeywords: ReadonlySet<string>;
}

export const SQL_DIALECT_POLICIES: Record<SqlDialect, SqlDialectPolicy> = {
  generic: {
    allowedStartKeywords: SQL_ALLOWED_START_KEYWORD_SET,
    forbiddenKeywords: SQL_FORBIDDEN_KEYWORD_SET,
  },
  postgres: {
    allowedStartKeywords: SQL_ALLOWED_START_KEYWORD_SET,
    forbiddenKeywords: SQL_FORBIDDEN_KEYWORD_SET,
  },
  mysql: {
    allowedStartKeywords: SQL_ALLOWED_START_KEYWORD_SET,
    forbiddenKeywords: SQL_FORBIDDEN_KEYWORD_SET,
  },
  hogql: {
    allowedStartKeywords: SQL_ALLOWED_START_KEYWORD_SET,
    forbiddenKeywords: SQL_FORBIDDEN_KEYWORD_SET,
  },
};

export type SqlValidationResult =
  | { isValid: true }
  | { isValid: false; error: string };

export function validateReadOnlySql(
  query: string,
  dialect: SqlDialect = "generic",
): SqlValidationResult {
  if (!query || typeof query !== "string") {
    return { isValid: false, error: "Query must be a non-empty string." };
  }

  const withoutComments = stripSqlComments(query.trim());
  const stripped = stripQuotedStrings(withoutComments);
  const policy = SQL_DIALECT_POLICIES[dialect];
  const tokens = getSqlKeywordTokens(stripped);

  if (!tokens[0] || !policy.allowedStartKeywords.has(tokens[0])) {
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

  for (const keyword of tokens) {
    if (policy.forbiddenKeywords.has(keyword)) {
      return {
        isValid: false,
        error: `Query contains forbidden keyword: ${keyword}.`,
      };
    }
  }

  return { isValid: true };
}

function getSqlKeywordTokens(query: string) {
  const tokens: string[] = [];

  for (let index = 0; index < query.length; index += 1) {
    const char = query[index];

    if (!isIdentifierStart(char)) {
      continue;
    }

    let endIndex = index + 1;
    while (endIndex < query.length && isIdentifierPart(query[endIndex])) {
      endIndex += 1;
    }

    tokens.push(query.slice(index, endIndex).toUpperCase());
    index = endIndex - 1;
  }

  return tokens;
}

function isIdentifierStart(char: string | undefined) {
  if (!char) return false;

  const code = char.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || char === "_";
}

function isIdentifierPart(char: string | undefined) {
  if (!char) return false;

  const code = char.charCodeAt(0);
  return isIdentifierStart(char) || (code >= 48 && code <= 57);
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
