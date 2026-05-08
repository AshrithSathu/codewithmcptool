import { describe, expect, test } from "vitest";
import { prepareReadOnlyPosthogQuery } from "../src/security/posthog-query-policy.js";

describe("prepareReadOnlyPosthogQuery", () => {
  test("requires a query kind", () => {
    expect(prepareReadOnlyPosthogQuery({}, 100)).toEqual({
      isValid: false,
      error: "PostHog query object must include a string kind.",
    });
  });

  test("allows non-HogQL query objects", () => {
    expect(
      prepareReadOnlyPosthogQuery({ kind: "TrendsQuery", series: [{ kind: "EventsNode" }] }, 100),
    ).toEqual({
      isValid: true,
      query: { kind: "TrendsQuery", series: [{ kind: "EventsNode" }] },
    });
  });

  test("adds a limit to embedded HogQL queries", () => {
    expect(
      prepareReadOnlyPosthogQuery({ kind: "HogQLQuery", query: "SELECT event FROM events" }, 100),
    ).toEqual({
      isValid: true,
      query: { kind: "HogQLQuery", query: "SELECT event FROM events LIMIT 100" },
    });
  });

  test("blocks unsafe embedded HogQL queries", () => {
    expect(
      prepareReadOnlyPosthogQuery(
        { kind: "InsightVizNode", source: { kind: "HogQLQuery", query: "DELETE FROM events" } },
        100,
      ).isValid,
    ).toBe(false);
  });
});
