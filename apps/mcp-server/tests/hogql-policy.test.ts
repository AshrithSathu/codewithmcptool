import { describe, expect, test } from "vitest";
import { validateReadOnlyHogql } from "../src/security/hogql-policy.js";

describe("validateReadOnlyHogql", () => {
  test("allows select", () => {
    expect(validateReadOnlyHogql("SELECT event, count() FROM events GROUP BY event").isValid).toBe(
      true,
    );
  });

  test("blocks mutation keywords", () => {
    expect(validateReadOnlyHogql("DELETE FROM events").isValid).toBe(false);
  });

  test("blocks offset", () => {
    expect(validateReadOnlyHogql("SELECT * FROM events LIMIT 100 OFFSET 100").isValid).toBe(false);
  });

  test("allows forbidden words inside strings", () => {
    expect(validateReadOnlyHogql("SELECT 'DELETE' AS word FROM events").isValid).toBe(true);
  });
});
