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

  test("redacts Railway tokens and credential URLs inside strings", () => {
    expect(redactSecrets("token=railway_abcdefghijklmnopqrstuvwxyz1234567890")).toBe(
      "token=railway_[REDACTED]",
    );
    expect(redactSecrets("postgres://user:supersecret@example.com/db")).toBe(
      "postgres://user:[REDACTED]@example.com/db",
    );
  });

  test("redacts PostHog project and personal tokens inside strings", () => {
    expect(redactSecrets("project=phc_abcdefghijklmnopqrstuvwxyz1234567890")).toBe(
      "project=ph_[REDACTED]",
    );
    expect(redactSecrets("personal=phx_abcdefghijklmnopqrstuvwxyz1234567890")).toBe(
      "personal=ph_[REDACTED]",
    );
  });

  test("redacts Google Cloud tokens and private keys inside strings", () => {
    expect(redactSecrets("access_token=ya29.a0AfH6SM_example-token")).toBe(
      "access_token=ya29.[REDACTED]",
    );
    expect(redactSecrets("apiKey=AIzaSyA1234567890abcdefghijklmnop")).toBe(
      "apiKey=AIza[REDACTED]",
    );
    expect(redactSecrets("-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----")).toBe(
      "[REDACTED_PRIVATE_KEY]",
    );
  });
});
