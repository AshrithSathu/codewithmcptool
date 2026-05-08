import { describe, expect, test } from "vitest";
import {
  REDIS_FORBIDDEN_COMMAND_SET,
  REDIS_READ_ONLY_COMMAND_SET,
  validateReadOnlyRedisCommand,
} from "../src/security/redis-policy.js";

describe("validateReadOnlyRedisCommand", () => {
  test("allows read-only commands", () => {
    expect(validateReadOnlyRedisCommand("GET")).toEqual({ isValid: true, command: "GET" });
    expect(validateReadOnlyRedisCommand("hgetall")).toEqual({
      isValid: true,
      command: "HGETALL",
    });
  });

  test("blocks write commands", () => {
    expect(validateReadOnlyRedisCommand("SET").isValid).toBe(false);
    expect(validateReadOnlyRedisCommand("FLUSHDB").isValid).toBe(false);
  });

  test("rejects unknown commands by default", () => {
    expect(validateReadOnlyRedisCommand("MODULE").isValid).toBe(false);
  });

  test("exports command sets for policy maintenance", () => {
    expect(REDIS_READ_ONLY_COMMAND_SET.has("SCAN")).toBe(true);
    expect(REDIS_FORBIDDEN_COMMAND_SET.has("DEL")).toBe(true);
  });
});
