import { afterEach, describe, expect, test, vi } from "vitest";
import { createSentryAdapter } from "../src/integrations/sentry/adapter.js";

const fetchMock = vi.fn();

globalThis.fetch = fetchMock;

function createAdapter() {
  return createSentryAdapter({
    apiBase: "https://sentry.io",
    token: "sntrys_test",
    organizationSlug: "acme",
    maxResults: 25,
    timeoutMs: 1_000,
  });
}

function mockJson(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

function mockText(body: string, contentType = "text/plain") {
  fetchMock.mockResolvedValueOnce(
    new Response(body, {
      status: 200,
      headers: { "content-type": contentType, "content-length": String(body.length) },
    }),
  );
}

function lastFetchCall() {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");

  return {
    url: new URL(String(call[0])),
    init: call[1] as RequestInit,
  };
}

describe("sentry adapter", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  test("uses bearer auth and GET requests", async () => {
    mockJson({ id: "user_1" });

    await createAdapter().getAuthenticatedUser();

    const { url, init } = lastFetchCall();
    expect(url.toString()).toBe("https://sentry.io/api/0/auth/");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sntrys_test");
  });

  test("discovers Sentry SaaS regions before listing organizations", async () => {
    mockJson({ regions: [{ url: "https://us.sentry.io" }, { url: "https://eu.sentry.io" }] });
    mockJson([{ slug: "acme", links: { regionUrl: "https://us.sentry.io" } }]);
    mockJson([{ slug: "acme-eu", links: { regionUrl: "https://eu.sentry.io" } }]);

    const result = await createAdapter().listOrganizations({ query: "acme", limit: 50 });

    expect(result).toEqual([
      { slug: "acme", links: { regionUrl: "https://us.sentry.io" } },
      { slug: "acme-eu", links: { regionUrl: "https://eu.sentry.io" } },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const regionsUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(regionsUrl.toString()).toBe("https://sentry.io/api/0/users/me/regions/");

    const orgUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(orgUrl.toString()).toBe("https://us.sentry.io/api/0/organizations/?per_page=25&query=acme");
  });

  test("uses region URL overrides for organization-scoped reads", async () => {
    mockJson([{ slug: "frontend" }]);

    await createAdapter().listProjects({ organizationSlug: "acme", regionUrl: "https://us.sentry.io", query: "front", limit: 5 });

    const { url } = lastFetchCall();
    expect(url.origin).toBe("https://us.sentry.io");
    expect(url.pathname).toBe("/api/0/organizations/acme/projects/");
    expect(url.searchParams.get("per_page")).toBe("5");
    expect(url.searchParams.get("query")).toBe("front");
  });

  test("caps issue search results and applies read defaults", async () => {
    mockJson([]);

    await createAdapter().listIssues({
      organizationSlug: "acme",
      projectSlugOrId: "frontend",
      query: "level:error",
      limit: 100,
    });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/0/projects/acme/frontend/issues/");
    expect(url.searchParams.get("per_page")).toBe("25");
    expect(url.searchParams.get("query")).toBe("level:error");
    expect(url.searchParams.get("sort")).toBe("date");
    expect(url.searchParams.get("statsPeriod")).toBe("24h");
    expect(url.searchParams.get("collapse")).toBe("unhandled");
  });

  test("maps event search to Sentry events API parameters", async () => {
    mockJson({ data: [] });

    await createAdapter().searchEvents({
      organizationSlug: "acme",
      dataset: "metrics",
      fields: ["metric.name", "count()"],
      sort: "-count()",
      projectId: "123",
      statsPeriod: "7d",
      limit: 10,
    });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/0/organizations/acme/events/");
    expect(url.searchParams.get("dataset")).toBe("tracemetrics");
    expect(url.searchParams.get("project")).toBe("123");
    expect(url.searchParams.get("sort")).toBe("-count()");
    expect(url.searchParams.get("statsPeriod")).toBe("7d");
    expect(url.searchParams.getAll("field")).toEqual(["metric.name", "count()"]);
  });

  test("gets enriched issue details with read-only follow-up endpoints", async () => {
    mockJson({ id: "123", shortId: "FRONTEND-1", type: "error", issueCategory: "error" });
    mockJson({ id: "event_1" });
    mockJson([{ id: "jira_1" }]);
    mockJson({ autofix: null });
    mockJson({ "123": ["replay_1"] });

    const result = await createAdapter().getIssueDetails({ organizationSlug: "acme", issueId: "FRONTEND-1" });

    expect(result).toEqual({
      issue: { id: "123", shortId: "FRONTEND-1", type: "error", issueCategory: "error" },
      latestEvent: { id: "event_1" },
      externalIssues: [{ id: "jira_1" }],
      autofixState: { autofix: null },
      replayIds: { "123": ["replay_1"] },
    });

    const paths = fetchMock.mock.calls.map((call) => new URL(String(call[0])).pathname);
    expect(paths).toEqual([
      "/api/0/organizations/acme/issues/FRONTEND-1/",
      "/api/0/organizations/acme/issues/123/events/latest/",
      "/api/0/organizations/acme/issues/123/external-issues/",
      "/api/0/organizations/acme/issues/123/autofix/",
      "/api/0/organizations/acme/replay-count/",
    ]);
  });

  test("maps trace and replay read endpoints", async () => {
    mockJson({ span_count: 3 });
    await createAdapter().getTraceMeta({ organizationSlug: "acme", traceId: "0123456789abcdef0123456789abcdef" });
    expect(lastFetchCall().url.toString()).toBe("https://sentry.io/api/0/organizations/acme/trace-meta/0123456789abcdef0123456789abcdef/?statsPeriod=14d");

    mockJson([]);
    await createAdapter().getTrace({ organizationSlug: "acme", traceId: "0123456789abcdef0123456789abcdef", limit: 20, project: "123" });
    expect(lastFetchCall().url.searchParams.get("limit")).toBe("20");
    expect(lastFetchCall().url.searchParams.get("project")).toBe("123");

    mockJson({ data: [] });
    await createAdapter().searchReplays({ organizationSlug: "acme", query: "count_errors:>0", environment: ["prod", "staging"], sort: "-count_errors" });
    expect(lastFetchCall().url.pathname).toBe("/api/0/organizations/acme/replays/");
    expect(lastFetchCall().url.searchParams.getAll("environment")).toEqual(["prod", "staging"]);
    expect(lastFetchCall().url.searchParams.get("sort")).toBe("-count_errors");
  });

  test("maps event attachment metadata and download endpoints", async () => {
    mockJson([{ id: "att_1", name: "log.txt", mimetype: "text/plain" }]);
    await createAdapter().listEventAttachments({ organizationSlug: "acme", projectSlug: "frontend", eventId: "event_1" });
    expect(lastFetchCall().url.pathname).toBe("/api/0/projects/acme/frontend/events/event_1/attachments/");

    mockJson([{ id: "att_1", name: "log.txt", mimetype: "text/plain" }]);
    mockText("hello log");
    const attachment = await createAdapter().getEventAttachment({
      organizationSlug: "acme",
      projectSlug: "frontend",
      eventId: "event_1",
      attachmentId: "att_1",
    });

    expect(attachment).toMatchObject({
      attachment: { id: "att_1", name: "log.txt", mimetype: "text/plain" },
      contentType: "text/plain",
      byteLength: 9,
      text: "hello log",
    });
    expect(lastFetchCall().url.pathname).toBe("/api/0/projects/acme/frontend/events/event_1/attachments/att_1/");
    expect(lastFetchCall().url.searchParams.get("download")).toBe("1");
  });

  test("maps profiling and docs read endpoints", async () => {
    mockJson({ profiles: [] });
    await createAdapter().getProfileFlamegraph({ organizationSlug: "acme", projectId: "123", transactionName: "GET /api/users" });
    expect(lastFetchCall().url.pathname).toBe("/api/0/organizations/acme/profiling/flamegraph/");
    expect(lastFetchCall().url.searchParams.get("project")).toBe("123");
    expect(lastFetchCall().url.searchParams.get("query")).toBe('event.type:transaction transaction:"GET /api/users"');

    mockJson({ results: [] });
    await createAdapter().searchDocs({ query: "nextjs setup", maxResults: 2, guide: "javascript/nextjs" });
    expect(lastFetchCall().url.toString()).toBe("https://mcp.sentry.dev/api/search");
    expect(lastFetchCall().init.method).toBe("POST");
    expect(lastFetchCall().init.body).toBe(JSON.stringify({ query: "nextjs setup", maxResults: 2, guide: "javascript/nextjs" }));

    mockText("# Next.js docs", "text/markdown");
    await createAdapter().getDoc({ path: "/platforms/javascript/guides/nextjs.md" });
    expect(lastFetchCall().url.toString()).toBe("https://docs.sentry.io/platforms/javascript/guides/nextjs.md");
  });

  test("rejects conflicting time filters before making a request", async () => {
    expect(() =>
      createAdapter().searchEvents({
        organizationSlug: "acme",
        statsPeriod: "24h",
        start: "2026-05-01T00:00:00Z",
        end: "2026-05-02T00:00:00Z",
      }),
    ).toThrow("Use either Sentry statsPeriod or start/end");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("redacts secret-looking API error fields", async () => {
    mockJson({ detail: "Missing permission", access_token: "sntrys_secret" }, 403);

    await expect(createAdapter().getAuthenticatedUser()).rejects.toThrow("[REDACTED]");
  });
});
