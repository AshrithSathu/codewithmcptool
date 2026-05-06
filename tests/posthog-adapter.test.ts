import { describe, expect, test } from "vitest";
import { createPosthogAdapter } from "../src/integrations/posthog/adapter.js";

const adapter = createPosthogAdapter({
  host: "https://us.posthog.com",
  projectId: "12345",
  personalApiKey: "phx_test",
  queryMaxLimit: 1_000,
  timeoutMs: 1_000,
});

describe("posthog adapter", () => {
  test("rejects relative project paths for a different project", () => {
    expect(() => adapter.getProjectApi("api/projects/99999/persons/")).toThrow(
      "PostHog API URL must be scoped to the configured project.",
    );
  });
});
