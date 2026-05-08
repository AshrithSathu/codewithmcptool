import { describe, expect, test } from "vitest";
import {
  normalizeMongoLimit,
  validateMongoAggregationPipeline,
  validateMongoFilter,
  validateMongoNamespace,
} from "../src/security/mongodb-policy.js";

describe("mongodb policy", () => {
  test("accepts safe filters", () => {
    expect(validateMongoFilter({ status: "active", age: { $gte: 18 } }).isValid).toBe(true);
  });

  test("rejects $where anywhere in filters", () => {
    const validation = validateMongoFilter({ profile: { $where: "this.password" } });

    expect(validation.isValid).toBe(false);
    expect(validation.error).toContain("$where");
  });

  test("rejects server-side JavaScript operators inside filters", () => {
    const validation = validateMongoFilter({
      $expr: {
        $function: {
          body: "function() { return true; }",
          args: [],
          lang: "js",
        },
      },
    });

    expect(validation.isValid).toBe(false);
    expect(validation.error).toContain("$function");
  });

  test("rejects write aggregation stages", () => {
    expect(validateMongoAggregationPipeline([{ $match: {} }, { $out: "copy" }]).isValid).toBe(false);
    expect(validateMongoAggregationPipeline([{ $merge: "target" }]).isValid).toBe(false);
  });

  test("rejects server-side JavaScript aggregation operators", () => {
    const validation = validateMongoAggregationPipeline([
      {
        $project: {
          value: {
            $function: {
              body: "function() { return 1; }",
              args: [],
              lang: "js",
            },
          },
        },
      },
    ]);

    expect(validation.isValid).toBe(false);
    expect(validation.error).toContain("$function");
  });

  test("requires one operator per aggregation stage", () => {
    expect(validateMongoAggregationPipeline([{ $match: {}, $limit: 10 }]).isValid).toBe(false);
  });

  test("validates namespace names", () => {
    expect(validateMongoNamespace("app", "users").isValid).toBe(true);
    expect(validateMongoNamespace("", "users").isValid).toBe(false);
    expect(validateMongoNamespace("bad/name", "users").isValid).toBe(false);
    expect(validateMongoNamespace("app", "").isValid).toBe(false);
  });

  test("normalizes limits", () => {
    expect(normalizeMongoLimit(undefined, 100, 1_000)).toBe(100);
    expect(normalizeMongoLimit(0, 100, 1_000)).toBe(1);
    expect(normalizeMongoLimit(5.9, 100, 1_000)).toBe(5);
    expect(normalizeMongoLimit(5_000, 100, 1_000)).toBe(1_000);
  });
});
