import { describe, expect, test } from "vitest";
import { redactSecrets } from "../src/security/redaction.js";

describe("redactSecrets", () => {
  test("redacts secret-like object fields", () => {
    expect(redactSecrets({ apiKey: "abc", nested: { password: "secret", name: "ok" } })).toEqual({
      apiKey: "[REDACTED]",
      nested: { password: "[REDACTED]", name: "ok" },
    });
  });

  test("redacts bearer tokens inside strings", () => {
    expect(redactSecrets("Authorization: Bearer abc.def.ghi")).toBe(
      "Authorization: Bearer [REDACTED]",
    );
  });
});
