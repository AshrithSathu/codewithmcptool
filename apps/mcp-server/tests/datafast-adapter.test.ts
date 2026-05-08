import { afterEach, describe, expect, test, vi } from "vitest";
import { createDatafastAdapter } from "../src/integrations/datafast/adapter.js";

const fetchMock = vi.fn();

globalThis.fetch = fetchMock;

function createAdapter() {
  return createDatafastAdapter({
    apiBase: "https://datafa.st",
    token: "dft_test",
    websiteId: "website_123",
    maxResults: 100,
    timeoutMs: 1_000,
  });
}

function mockSuccess(data: unknown = []) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ status: "success", data }), {
      status: 200,
      headers: { "content-type": "application/json" },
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

describe("datafast adapter", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  test("uses bearer auth and GET requests", async () => {
    mockSuccess([{ id: "account" }]);

    await createAdapter().getAccount();

    const { url, init } = lastFetchCall();
    expect(url.toString()).toBe("https://datafa.st/api/v1/admin/account");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer dft_test");
  });

  test("adds configured website ID to analytics requests", async () => {
    mockSuccess([{ visitors: 10 }]);

    await createAdapter().getOverview({ startAt: "2026-05-01", endAt: "2026-05-06" });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/analytics/overview");
    expect(url.searchParams.get("websiteId")).toBe("website_123");
    expect(url.searchParams.get("startAt")).toBe("2026-05-01");
    expect(url.searchParams.get("endAt")).toBe("2026-05-06");
  });

  test("caps list limits to configured max results", async () => {
    mockSuccess([]);

    await createAdapter().getBreakdown("pages", { limit: 250, offset: 5 });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/analytics/pages");
    expect(url.searchParams.get("limit")).toBe("100");
    expect(url.searchParams.get("offset")).toBe("5");
  });

  test("maps visitor filters to DataFast API query parameters", async () => {
    mockSuccess([]);

    await createAdapter().listVisitors({
      visitedPageContains: "/docs",
      completedGoal: "signup",
      utmCampaign: "launch",
      isCustomer: true,
      hasRevenue: true,
    });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/visitors");
    expect(url.searchParams.get("visitedPageContains")).toBe("/docs");
    expect(url.searchParams.get("completedGoal")).toBe("signup");
    expect(url.searchParams.get("utm_campaign")).toBe("launch");
    expect(url.searchParams.get("isCustomer")).toBe("true");
    expect(url.searchParams.get("hasRevenue")).toBe("true");
  });

  test("maps analytics filters to DataFast API query parameters", async () => {
    mockSuccess([]);

    await createAdapter().getTimeseries({
      country: "United States,Canada",
      device: "mobile",
      utmCampaign: "launch",
      page: "/pricing",
      entryPage: "/signup",
      hostname: "example.com",
    });

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/analytics/timeseries");
    expect(url.searchParams.get("country")).toBe("United States,Canada");
    expect(url.searchParams.get("device")).toBe("mobile");
    expect(url.searchParams.get("utm_campaign")).toBe("launch");
    expect(url.searchParams.get("page")).toBe("/pricing");
    expect(url.searchParams.get("entry_page")).toBe("/signup");
    expect(url.searchParams.get("hostname")).toBe("example.com");
  });

  test("uses time-series totals for revenue summary with dashboard periods", async () => {
    mockSuccess([{ timezone: "Asia/Calcutta" }]);
    mockSuccess({ totals: { revenue: 129 } });

    await createAdapter().getRevenueSummary({ period: "last24h" });

    expect(fetchMock).toHaveBeenCalledTimes(2);

    const metadataCall = fetchMock.mock.calls[0];
    const metadataUrl = new URL(String(metadataCall[0]));
    expect(metadataUrl.pathname).toBe("/api/v1/analytics/metadata");
    expect(metadataUrl.searchParams.get("fields")).toBe("timezone");

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/analytics/timeseries");
    expect(url.searchParams.get("fields")).toBe("visitors,sessions,revenue,conversion_rate");
    expect(url.searchParams.get("interval")).toBe("hour");
    expect(url.searchParams.get("websiteId")).toBe("website_123");
    expect(url.searchParams.get("startAt")).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(url.searchParams.get("endAt")).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test("requires a website ID for website-scoped admin tools", async () => {
    const adapter = createDatafastAdapter({
      apiBase: "https://datafa.st",
      token: "dft_test",
      maxResults: 100,
      timeoutMs: 1_000,
    });

    expect(() => adapter.listGoals()).toThrow("DataFast websiteId is required");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("maps remaining read-only admin endpoints", async () => {
    mockSuccess([]);
    await createAdapter().listTeam();
    expect(lastFetchCall().url.pathname).toBe("/api/v1/admin/websites/website_123/team");

    mockSuccess([]);
    await createAdapter().listApiKeys();
    expect(lastFetchCall().url.pathname).toBe("/api/v1/admin/websites/website_123/apikeys");

    mockSuccess([]);
    await createAdapter().listAccessTokens();
    expect(lastFetchCall().url.pathname).toBe("/api/v1/admin/access-tokens");
  });

  test("maps realtime map endpoint", async () => {
    mockSuccess({ recentPayments: [] });

    await createAdapter().getRealtimeMap();

    const { url } = lastFetchCall();
    expect(url.pathname).toBe("/api/v1/analytics/realtime/map");
    expect(url.searchParams.get("websiteId")).toBe("website_123");
  });

  test("throws API error messages", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: "error", error: { message: "Missing permission" } }),
        { status: 403, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(createAdapter().listWebsites()).rejects.toThrow("Missing permission");
  });
});
