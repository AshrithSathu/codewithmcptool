import { describe, expect, test } from "vitest";
import { validateReadOnlySql } from "../src/security/sql-policy.js";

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
});
