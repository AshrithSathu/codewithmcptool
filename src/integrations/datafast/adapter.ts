import { redactSecrets } from "../../security/redaction.js";
import { isDatafastConfigured, type DatafastConfig } from "./config.js";

export type DatafastBreakdown =
  | "pages"
  | "referrers"
  | "countries"
  | "regions"
  | "cities"
  | "browsers"
  | "devices"
  | "os"
  | "campaigns"
  | "goals"
  | "hostnames"
  | "metadata";

export interface DatafastRangeInput {
  websiteId?: string;
  startAt?: string;
  endAt?: string;
  timezone?: string;
  fields?: string;
  limit?: number;
  offset?: number;
}

export interface DatafastTimeseriesInput extends DatafastRangeInput {
  interval?: "hour" | "day" | "week" | "month";
}

export interface DatafastVisitorListInput extends DatafastRangeInput {
  visitedPage?: string;
  visitedPageContains?: string;
  completedGoal?: string;
  country?: string;
  region?: string;
  city?: string;
  browser?: string;
  os?: string;
  device?: string;
  referrer?: string;
  hostname?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  ref?: string;
  source?: string;
  via?: string;
  isCustomer?: boolean;
}

export interface DatafastAdapter {
  engine: "datafast";
  getAccount(): Promise<unknown>;
  listWebsites(): Promise<unknown>;
  getWebsite(websiteId?: string): Promise<unknown>;
  getOverview(input: DatafastRangeInput): Promise<unknown>;
  getTimeseries(input: DatafastTimeseriesInput): Promise<unknown>;
  getBreakdown(breakdown: DatafastBreakdown, input: DatafastRangeInput): Promise<unknown>;
  getRealtime(websiteId?: string): Promise<unknown>;
  listVisitors(input: DatafastVisitorListInput): Promise<unknown>;
  getVisitor(visitorId: string, websiteId?: string): Promise<unknown>;
  listGoals(websiteId?: string): Promise<unknown>;
  listAlerts(websiteId?: string): Promise<unknown>;
  getAlert(alertId: string, websiteId?: string): Promise<unknown>;
  getAlertHistory(websiteId?: string): Promise<unknown>;
  listFunnels(websiteId?: string): Promise<unknown>;
  getFunnel(funnelId: string, websiteId?: string): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

const breakdownPaths: Record<DatafastBreakdown, string> = {
  pages: "/api/v1/analytics/pages",
  referrers: "/api/v1/analytics/referrers",
  countries: "/api/v1/analytics/countries",
  regions: "/api/v1/analytics/regions",
  cities: "/api/v1/analytics/cities",
  browsers: "/api/v1/analytics/browsers",
  devices: "/api/v1/analytics/devices",
  os: "/api/v1/analytics/operating-systems",
  campaigns: "/api/v1/analytics/campaigns",
  goals: "/api/v1/analytics/goals",
  hostnames: "/api/v1/analytics/hostnames",
  metadata: "/api/v1/analytics/metadata",
};

export function createDatafastAdapter(config: DatafastConfig): DatafastAdapter {
  function assertConfigured() {
    if (!isDatafastConfigured(config)) {
      throw new Error("DataFast is not configured. Set DATAFAST_TOKEN or DATAFAST_SITE_KEY.");
    }
  }

  async function requestJson(path: string, params?: Record<string, string | number | boolean | undefined>) {
    assertConfigured();

    const url = new URL(path, config.apiBase);
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(config.timeoutMs),
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();

    if (!response.ok || (body && typeof body === "object" && "status" in body && body.status === "error")) {
      throw new Error(`DataFast request failed with ${response.status}: ${JSON.stringify(redactSecrets(body))}`);
    }

    return body;
  }

  function withWebsite(input?: { websiteId?: string }) {
    return input?.websiteId ?? config.websiteId;
  }

  function rangeParams(input: DatafastRangeInput = {}) {
    return {
      websiteId: withWebsite(input),
      startAt: input.startAt,
      endAt: input.endAt,
      timezone: input.timezone,
      fields: input.fields,
      limit: capLimit(input.limit),
      offset: normalizeOffset(input.offset),
    };
  }

  function websitePath(websiteId: string | undefined, suffix = "") {
    const resolvedWebsiteId = websiteId ?? config.websiteId;
    if (!resolvedWebsiteId) throw new Error("DataFast websiteId is required for this tool.");
    return `/api/v1/admin/websites/${encodeURIComponent(resolvedWebsiteId)}${suffix}`;
  }

  return {
    engine: "datafast",

    getAccount() {
      return requestJson("/api/v1/admin/account");
    },

    listWebsites() {
      return requestJson("/api/v1/admin/websites");
    },

    getWebsite(websiteId) {
      return requestJson(websitePath(websiteId));
    },

    getOverview(input) {
      return requestJson("/api/v1/analytics/overview", rangeParams(input));
    },

    getTimeseries(input) {
      return requestJson("/api/v1/analytics/timeseries", {
        ...rangeParams(input),
        interval: input.interval,
      });
    },

    getBreakdown(breakdown, input) {
      return requestJson(breakdownPaths[breakdown], rangeParams(input));
    },

    getRealtime(websiteId) {
      return requestJson("/api/v1/analytics/realtime", { websiteId: withWebsite({ websiteId }) });
    },

    listVisitors(input) {
      return requestJson("/api/v1/visitors", {
        ...rangeParams(input),
        visitedPage: input.visitedPage,
        visitedPageContains: input.visitedPageContains,
        completedGoal: input.completedGoal,
        country: input.country,
        region: input.region,
        city: input.city,
        browser: input.browser,
        os: input.os,
        device: input.device,
        referrer: input.referrer,
        hostname: input.hostname,
        utm_source: input.utmSource,
        utm_medium: input.utmMedium,
        utm_campaign: input.utmCampaign,
        utm_term: input.utmTerm,
        utm_content: input.utmContent,
        ref: input.ref,
        source: input.source,
        via: input.via,
        isCustomer: input.isCustomer ? "true" : undefined,
      });
    },

    getVisitor(visitorId, websiteId) {
      return requestJson(`/api/v1/visitors/${encodeURIComponent(visitorId)}`, {
        websiteId: withWebsite({ websiteId }),
      });
    },

    listGoals(websiteId) {
      return requestJson(websitePath(websiteId, "/goals"));
    },

    listAlerts(websiteId) {
      return requestJson(websitePath(websiteId, "/alerts"));
    },

    getAlert(alertId, websiteId) {
      return requestJson(websitePath(websiteId, `/alerts/${encodeURIComponent(alertId)}`));
    },

    getAlertHistory(websiteId) {
      return requestJson(websitePath(websiteId, "/alerts/history"));
    },

    listFunnels(websiteId) {
      return requestJson(websitePath(websiteId, "/funnels"));
    },

    getFunnel(funnelId, websiteId) {
      return requestJson(websitePath(websiteId, `/funnels/${encodeURIComponent(funnelId)}`));
    },

    async healthCheck() {
      if (!isDatafastConfigured(config)) return false;
      await requestJson("/api/v1/admin/account");
      return true;
    },

    async close() {
      // Uses one-shot fetch calls; no persistent client to close.
    },
  };

  function capLimit(value: number | undefined) {
    if (!Number.isFinite(value) || value === undefined) return config.maxResults;
    return Math.min(Math.max(Math.trunc(value), 1), config.maxResults);
  }

  function normalizeOffset(value: number | undefined) {
    if (!Number.isFinite(value) || value === undefined) return undefined;
    return Math.max(Math.trunc(value), 0);
  }
}
