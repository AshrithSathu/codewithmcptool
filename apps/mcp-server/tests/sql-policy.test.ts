import { describe, expect, test } from "vitest";
import {
  SQL_DIALECT_POLICIES,
  SQL_FORBIDDEN_KEYWORD_SET,
  validateReadOnlySql,
} from "../src/security/sql-policy.js";

describe("validateReadOnlySql", () => {
  test("allows select", () => {
    expect(validateReadOnlySql("SELECT * FROM users").isValid).toBe(true);
  });

  test("allows with", () => {
    expect(validateReadOnlySql("WITH x AS (SELECT 1) SELECT * FROM x").isValid).toBe(true);
  });

  test("blocks delete", () => {
    expect(validateReadOnlySql("DELETE FROM users").isValid).toBe(false);
  });

  test("blocks multiple statements", () => {
    expect(validateReadOnlySql("SELECT 1; DROP TABLE users").isValid).toBe(false);
  });

  test("ignores forbidden words in strings", () => {
    expect(validateReadOnlySql("SELECT 'DELETE' AS word").isValid).toBe(true);
  });

  test("ignores forbidden words inside identifiers", () => {
    expect(validateReadOnlySql("SELECT updated_at FROM users").isValid).toBe(true);
  });

  test("exports forbidden keyword set for dialect policy maintenance", () => {
    expect(SQL_FORBIDDEN_KEYWORD_SET.has("DELETE")).toBe(true);
    expect(SQL_FORBIDDEN_KEYWORD_SET.has("UPDATED_AT")).toBe(false);
  });

  test("uses dialect policy maps for postgres and mysql", () => {
    expect(SQL_DIALECT_POLICIES.postgres.forbiddenKeywords.has("UPDATE")).toBe(true);
    expect(SQL_DIALECT_POLICIES.mysql.allowedStartKeywords.has("SELECT")).toBe(true);
    expect(validateReadOnlySql("SELECT * FROM users", "mysql").isValid).toBe(true);
  });
});
