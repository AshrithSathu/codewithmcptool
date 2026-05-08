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

export type DatafastPeriod =
  | "today"
  | "yesterday"
  | "last24h"
  | "last7d"
  | "last30d"
  | "last12m"
  | "week"
  | "month"
  | "year"
  | "all";

export interface DatafastRangeInput {
  websiteId?: string;
  period?: DatafastPeriod;
  startAt?: string;
  endAt?: string;
  timezone?: string;
  fields?: string;
  limit?: number;
  offset?: number;
  country?: string;
  region?: string;
  city?: string;
  browser?: string;
  os?: string;
  device?: string;
  referrer?: string;
  hostname?: string;
  page?: string;
  entryPage?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  ref?: string;
  source?: string;
  via?: string;
}

export interface DatafastTimeseriesInput extends DatafastRangeInput {
  interval?: "hour" | "day" | "week" | "month";
}

export interface DatafastVisitorListInput extends DatafastRangeInput {
  visitedPage?: string;
  visitedPageContains?: string;
  completedGoal?: string;
  isCustomer?: boolean;
  hasRevenue?: boolean;
}

export interface DatafastAdapter {
  engine: "datafast";
  getAccount(): Promise<unknown>;
  listWebsites(): Promise<unknown>;
  getWebsite(websiteId?: string): Promise<unknown>;
  getOverview(input: DatafastRangeInput): Promise<unknown>;
  getTimeseries(input: DatafastTimeseriesInput): Promise<unknown>;
  getRevenueSummary(input: DatafastRangeInput): Promise<unknown>;
  getBreakdown(breakdown: DatafastBreakdown, input: DatafastRangeInput): Promise<unknown>;
  getRealtime(websiteId?: string): Promise<unknown>;
  getRealtimeMap(websiteId?: string): Promise<unknown>;
  listVisitors(input: DatafastVisitorListInput): Promise<unknown>;
  getVisitor(visitorId: string, websiteId?: string): Promise<unknown>;
  listGoals(websiteId?: string): Promise<unknown>;
  listAlerts(websiteId?: string): Promise<unknown>;
  getAlert(alertId: string, websiteId?: string): Promise<unknown>;
  getAlertHistory(websiteId?: string): Promise<unknown>;
  listFunnels(websiteId?: string): Promise<unknown>;
  getFunnel(funnelId: string, websiteId?: string): Promise<unknown>;
  listTeam(websiteId?: string): Promise<unknown>;
  listApiKeys(websiteId?: string): Promise<unknown>;
  listAccessTokens(): Promise<unknown>;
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

  async function rangeParams(input: DatafastRangeInput = {}) {
    const resolvedRange = await resolveRange(input);

    return {
      websiteId: withWebsite(input),
      startAt: resolvedRange.startAt,
      endAt: resolvedRange.endAt,
      timezone: resolvedRange.timezone,
      fields: input.fields,
      limit: capLimit(input.limit),
      offset: normalizeOffset(input.offset),
      country: input.country,
      region: input.region,
      city: input.city,
      browser: input.browser,
      os: input.os,
      device: input.device,
      referrer: input.referrer,
      hostname: input.hostname,
      page: input.page,
      entry_page: input.entryPage,
      utm_source: input.utmSource,
      utm_medium: input.utmMedium,
      utm_campaign: input.utmCampaign,
      utm_term: input.utmTerm,
      utm_content: input.utmContent,
      ref: input.ref,
      source: input.source,
      via: input.via,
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

    async getOverview(input) {
      return requestJson("/api/v1/analytics/overview", await rangeParams(input));
    },

    async getTimeseries(input) {
      return requestJson("/api/v1/analytics/timeseries", {
        ...(await rangeParams({
          ...input,
          fields: input.fields ?? "visitors,sessions,revenue,conversion_rate",
        })),
        interval: input.interval ?? defaultIntervalForPeriod(input.period),
      });
    },

    async getRevenueSummary(input) {
      return requestJson("/api/v1/analytics/timeseries", {
        ...(await rangeParams({
          ...input,
          fields: "visitors,sessions,revenue,conversion_rate",
          limit: input.limit ?? 100,
        })),
        interval: "hour",
      });
    },

    async getBreakdown(breakdown, input) {
      return requestJson(breakdownPaths[breakdown], await rangeParams(input));
    },

    getRealtime(websiteId) {
      return requestJson("/api/v1/analytics/realtime", { websiteId: withWebsite({ websiteId }) });
    },

    getRealtimeMap(websiteId) {
      return requestJson("/api/v1/analytics/realtime/map", { websiteId: withWebsite({ websiteId }) });
    },

    async listVisitors(input) {
      return requestJson("/api/v1/visitors", {
        ...(await rangeParams(input)),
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
        hasRevenue: input.hasRevenue ? "true" : undefined,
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

    listTeam(websiteId) {
      return requestJson(websitePath(websiteId, "/team"));
    },

    listApiKeys(websiteId) {
      return requestJson(websitePath(websiteId, "/apikeys"));
    },

    listAccessTokens() {
      return requestJson("/api/v1/admin/access-tokens");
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

  async function resolveRange(input: DatafastRangeInput) {
    if (!input.period || input.period === "all") {
      return { startAt: input.startAt, endAt: input.endAt, timezone: input.timezone };
    }

    if (input.startAt || input.endAt) {
      throw new Error("Use either DataFast period or startAt/endAt, not both.");
    }

    const timezone = input.timezone ?? await getWebsiteTimezone(input.websiteId);
    return { ...resolvePeriod(input.period, timezone), timezone };
  }

  async function getWebsiteTimezone(websiteId?: string) {
    const response = await requestJson("/api/v1/analytics/metadata", {
      websiteId: withWebsite({ websiteId }),
      fields: "timezone",
      limit: 1,
    });

    if (response && typeof response === "object" && "data" in response && Array.isArray(response.data)) {
      const timezone = response.data[0]?.timezone;
      if (typeof timezone === "string" && timezone) return timezone;
    }

    return undefined;
  }
}

function defaultIntervalForPeriod(period: DatafastPeriod | undefined) {
  if (period === "today" || period === "yesterday" || period === "last24h") return "hour";
  if (period === "last12m" || period === "year") return "month";
  return "day";
}

function resolvePeriod(period: DatafastPeriod, timezone: string | undefined) {
  const today = getDateParts(new Date(), timezone);

  switch (period) {
    case "last24h": {
      const now = getDateTimeParts(new Date(), timezone);
      const endLocal = new Date(Date.UTC(now.year, now.month - 1, now.day, now.hour, 59, 59, 999));
      const startLocal = new Date(Date.UTC(now.year, now.month - 1, now.day, now.hour - 23, 0, 0, 0));
      const startParts = datePartsFromUtcDate(startLocal);
      const endParts = datePartsFromUtcDate(endLocal);

      return {
        startAt: localDateTimeToIso(startParts, timezone, startLocal.getUTCHours(), 0, 0, 0),
        endAt: localDateTimeToIso(endParts, timezone, endLocal.getUTCHours(), 59, 59, 999),
      };
    }
    case "today":
      return { startAt: formatDateParts(today), endAt: formatDateParts(today) };
    case "yesterday": {
      const yesterday = shiftDate(today, -1);
      return { startAt: formatDateParts(yesterday), endAt: formatDateParts(yesterday) };
    }
    case "last7d":
      return { startAt: formatDateParts(shiftDate(today, -6)), endAt: formatDateParts(today) };
    case "last30d":
      return { startAt: formatDateParts(shiftDate(today, -29)), endAt: formatDateParts(today) };
    case "last12m":
      return { startAt: formatDateParts(startOfMonth(shiftMonth(today, -11))), endAt: formatDateParts(endOfMonth(today)) };
    case "week":
      return { startAt: formatDateParts(startOfIsoWeek(today)), endAt: formatDateParts(today) };
    case "month":
      return { startAt: formatDateParts(startOfMonth(today)), endAt: formatDateParts(today) };
    case "year":
      return { startAt: formatDateParts(startOfYear(today)), endAt: formatDateParts(today) };
    case "all":
      return { startAt: undefined, endAt: undefined };
  }
}

function getDateParts(date: Date, timezone: string | undefined) {
  if (!timezone) return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };

  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
}

function getDateTimeParts(date: Date, timezone: string | undefined) {
  if (!timezone) {
    return { ...getDateParts(date, undefined), hour: date.getHours() };
  }

  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
    hour: Number(parts.find((part) => part.type === "hour")?.value),
  };
}

function datePartsFromUtcDate(date: Date) {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function formatDateParts(parts: { year: number; month: number; day: number }) {
  return [parts.year.toString().padStart(4, "0"), parts.month.toString().padStart(2, "0"), parts.day.toString().padStart(2, "0")].join("-");
}

function shiftDate(parts: { year: number; month: number; day: number }, days: number) {
  return datePartsFromUtcDate(new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days)));
}

function shiftMonth(parts: { year: number; month: number; day: number }, months: number) {
  return datePartsFromUtcDate(new Date(Date.UTC(parts.year, parts.month - 1 + months, parts.day)));
}

function startOfMonth(parts: { year: number; month: number; day: number }, monthOffset = 0) {
  return datePartsFromUtcDate(new Date(Date.UTC(parts.year, parts.month - 1 + monthOffset, 1)));
}

function endOfMonth(parts: { year: number; month: number; day: number }, monthOffset = 0) {
  return datePartsFromUtcDate(new Date(Date.UTC(parts.year, parts.month + monthOffset, 0)));
}

function startOfYear(parts: { year: number; month: number; day: number }) {
  return { year: parts.year, month: 1, day: 1 };
}

function startOfIsoWeek(parts: { year: number; month: number; day: number }) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const day = date.getUTCDay() || 7;
  return shiftDate(parts, 1 - day);
}

function localDateTimeToIso(parts: { year: number; month: number; day: number }, timezone: string | undefined, hour: number, minute: number, second: number, millisecond: number) {
  if (!timezone) return new Date(parts.year, parts.month - 1, parts.day, hour, minute, second, millisecond).toISOString();

  const targetUtc = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, second, millisecond);
  let utc = targetUtc;

  for (let i = 0; i < 3; i += 1) {
    const zonedParts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(utc));
    const zonedAsUtc = Date.UTC(
      Number(zonedParts.find((part) => part.type === "year")?.value),
      Number(zonedParts.find((part) => part.type === "month")?.value) - 1,
      Number(zonedParts.find((part) => part.type === "day")?.value),
      Number(zonedParts.find((part) => part.type === "hour")?.value),
      Number(zonedParts.find((part) => part.type === "minute")?.value),
      Number(zonedParts.find((part) => part.type === "second")?.value),
      millisecond,
    );
    utc -= zonedAsUtc - targetUtc;
  }

  return new Date(utc).toISOString();
}
