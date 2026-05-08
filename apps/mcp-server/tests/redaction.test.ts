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

  test("does not redact analytics metric fields", () => {
    expect(
      redactSecrets({
        visitors: 167,
        sessions: 192,
        avg_session_duration: 42_000,
        revenue: 129,
        revenue_per_visitor: 0.77,
        conversion_rate: 0.62,
      }),
    ).toEqual({
      visitors: 167,
      sessions: 192,
      avg_session_duration: 42_000,
      revenue: 129,
      revenue_per_visitor: 0.77,
      conversion_rate: 0.62,
    });
  });
});
