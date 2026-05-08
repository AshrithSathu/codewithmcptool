import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import {
  createDatafastAdapter,
  type DatafastAdapter,
  type DatafastBreakdown,
  type DatafastRangeInput,
  type DatafastTimeseriesInput,
  type DatafastVisitorListInput,
} from "./adapter.js";
import { loadDatafastConfigFromHeaders, type DatafastConfig } from "./config.js";

const breakdownSchema = z.enum([
  "pages",
  "referrers",
  "countries",
  "regions",
  "cities",
  "browsers",
  "devices",
  "os",
  "campaigns",
  "goals",
  "hostnames",
  "metadata",
]);
const periodSchema = z.enum(["today", "yesterday", "last24h", "last7d", "last30d", "last12m", "week", "month", "year", "all"]);

const rangeSchema = {
  websiteId: z.string().optional().describe("Website ID. Required with dft_ account tokens unless X-DataFast-Website-Id is set."),
  period: periodSchema.optional().describe("Dashboard-style period, such as last24h, today, last7d, month, or all. Do not combine with startAt/endAt."),
  startAt: z.string().optional().describe("Optional range start, e.g. 2026-05-01 or 2026-05-01T00:00:00Z."),
  endAt: z.string().optional().describe("Optional range end. Must be paired with startAt by DataFast."),
  timezone: z.string().optional().describe("Optional IANA timezone, e.g. America/New_York."),
  fields: z.string().optional().describe("Optional comma-separated fields to include."),
  limit: z.number().int().positive().max(250).optional().describe("Max results. Capped by X-DataFast-Max-Results."),
  offset: z.number().int().nonnegative().optional().describe("Pagination offset."),
};

const analyticsFilterSchema = {
  country: z.string().optional().describe("Filter analytics by country name or code. Comma-separated values are supported."),
  region: z.string().optional().describe("Filter analytics by region/state. Comma-separated values are supported."),
  city: z.string().optional().describe("Filter analytics by city. Comma-separated values are supported."),
  browser: z.string().optional().describe("Filter analytics by browser, e.g. Chrome or Safari."),
  os: z.string().optional().describe("Filter analytics by operating system, e.g. Mac OS, Windows, iOS, Android."),
  device: z.string().optional().describe("Filter analytics by device type: desktop, mobile, or tablet."),
  referrer: z.string().optional().describe("Filter analytics by referrer domain or popular referrer name."),
  hostname: z.string().optional().describe("Filter analytics by hostname/domain."),
  page: z.string().optional().describe("Filter analytics by page path/URL."),
  entryPage: z.string().optional().describe("Filter analytics by entry page path/URL."),
  utmSource: z.string().optional().describe("Filter analytics by UTM source."),
  utmMedium: z.string().optional().describe("Filter analytics by UTM medium."),
  utmCampaign: z.string().optional().describe("Filter analytics by UTM campaign."),
  utmTerm: z.string().optional().describe("Filter analytics by UTM term."),
  utmContent: z.string().optional().describe("Filter analytics by UTM content."),
  ref: z.string().optional().describe("Filter analytics by ref URL parameter."),
  source: z.string().optional().describe("Filter analytics by source URL parameter."),
  via: z.string().optional().describe("Filter analytics by via URL parameter."),
};

const analyticsRangeSchema = { ...rangeSchema, ...analyticsFilterSchema };

const visitorFilterSchema = {
  visitedPage: z.string().optional(),
  visitedPageContains: z.string().optional(),
  completedGoal: z.string().optional(),
  country: z.string().optional(),
  region: z.string().optional(),
  city: z.string().optional(),
  browser: z.string().optional(),
  os: z.string().optional(),
  device: z.string().optional(),
  referrer: z.string().optional(),
  hostname: z.string().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmTerm: z.string().optional(),
  utmContent: z.string().optional(),
  ref: z.string().optional(),
  source: z.string().optional(),
  via: z.string().optional(),
  isCustomer: z.boolean().optional(),
  hasRevenue: z.boolean().optional().describe("Alias for visitors with revenue/payment events."),
};

export function registerDatafastTools(server: McpServer, defaultConfig: DatafastConfig) {
  registerDatafastSimpleTool(server, "datafast_account", "[DataFast] Get authenticated account metadata.", {}, (args, adapter) => adapter.getAccount());
  registerDatafastSimpleTool(server, "datafast_websites", "[DataFast] List websites visible to the token.", {}, (args, adapter) => adapter.listWebsites());
  registerDatafastSimpleTool(server, "datafast_website", "[DataFast] Get one website's settings.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.getWebsite(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_analytics_overview", "[DataFast] Get aggregate traffic and engagement metrics. Do not use this for revenue, sales, payment, or last24h revenue questions; use datafast_revenue instead.", analyticsRangeSchema, (args: DatafastRangeInput, adapter) => adapter.getOverview(args));
  registerDatafastSimpleTool(server, "datafast_analytics_timeseries", "[DataFast] Get analytics metrics over time. Can include payment-backed revenue when fields includes revenue, but datafast_revenue is preferred for revenue questions.", { ...analyticsRangeSchema, interval: z.enum(["hour", "day", "week", "month"]).optional() }, (args: DatafastTimeseriesInput, adapter) => adapter.getTimeseries(args));
  registerDatafastSimpleTool(server, "datafast_revenue", "[DataFast] Preferred tool for any DataFast revenue, sales, payment, MRR, conversion revenue, or last 24 hours revenue question. Uses payment-backed time-series totals and returns totals.revenue plus revenueBreakdown.", analyticsRangeSchema, (args: DatafastRangeInput, adapter) => adapter.getRevenueSummary(args));
  registerDatafastSimpleTool(server, "datafast_revenue_summary", "[DataFast] Alias of datafast_revenue. Get payment-backed revenue totals, revenue breakdown, visitors, sessions, and conversion totals from the DataFast time-series endpoint.", analyticsRangeSchema, (args: DatafastRangeInput, adapter) => adapter.getRevenueSummary(args));
  registerDatafastSimpleTool(server, "datafast_analytics_breakdown", "[DataFast] Get ranked analytics breakdowns for pages, referrers, countries, campaigns, goals, and more.", { ...analyticsRangeSchema, breakdown: breakdownSchema }, (args: DatafastRangeInput & { breakdown: DatafastBreakdown }, adapter) => adapter.getBreakdown(args.breakdown, args));
  registerDatafastSimpleTool(server, "datafast_realtime", "[DataFast] Get realtime visitor count.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.getRealtime(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_realtime_map", "[DataFast] Get realtime map data: active visitors, recent events, and recent payments.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.getRealtimeMap(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_visitors", "[DataFast] Search visitors by page, goal, source, device, location, campaign, customer status, or revenue events.", { ...rangeSchema, ...visitorFilterSchema }, (args: DatafastVisitorListInput, adapter) => adapter.listVisitors(args));
  registerDatafastSimpleTool(server, "datafast_visitor", "[DataFast] Get one visitor profile and activity details.", { visitorId: z.string().min(1), websiteId: z.string().optional() }, (args: { visitorId: string; websiteId?: string }, adapter) => adapter.getVisitor(args.visitorId, args.websiteId));
  registerDatafastSimpleTool(server, "datafast_goals", "[DataFast] List custom goals for a website.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.listGoals(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_alerts", "[DataFast] List alerts for a website.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.listAlerts(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_alert", "[DataFast] Get one alert.", { alertId: z.string().min(1), websiteId: z.string().optional() }, (args: { alertId: string; websiteId?: string }, adapter) => adapter.getAlert(args.alertId, args.websiteId));
  registerDatafastSimpleTool(server, "datafast_alert_history", "[DataFast] Get alert history for a website.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.getAlertHistory(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_funnels", "[DataFast] List funnels for a website.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.listFunnels(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_funnel", "[DataFast] Get one funnel.", { funnelId: z.string().min(1), websiteId: z.string().optional() }, (args: { funnelId: string; websiteId?: string }, adapter) => adapter.getFunnel(args.funnelId, args.websiteId));
  registerDatafastSimpleTool(server, "datafast_team", "[DataFast] List team members for a website. Read-only.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.listTeam(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_api_keys", "[DataFast] List website API key metadata. Key values are redacted by the MCP server.", { websiteId: z.string().optional() }, (args: { websiteId?: string }, adapter) => adapter.listApiKeys(args.websiteId));
  registerDatafastSimpleTool(server, "datafast_access_tokens", "[DataFast] List account access token metadata. Token values are redacted by the MCP server.", {}, (_args: Record<string, never>, adapter) => adapter.listAccessTokens());

  void defaultConfig;
}

function registerDatafastSimpleTool<TArgs>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, adapter: DatafastAdapter) => Promise<unknown>,
) {
  server.registerTool(toolName, { description, inputSchema }, async (args, extra) => {
    const startedAt = Date.now();
    let success = false;
    let adapter: DatafastAdapter | null = null;

    try {
      adapter = createDatafastAdapter(loadDatafastConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra)));
      const result = await handler(args as TArgs, adapter);
      success = true;
      return jsonContent({ ok: true, engine: "datafast", result: redactSecrets(result) });
    } catch (error) {
      return jsonContent({
        ok: false,
        engine: "datafast",
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await adapter?.close().catch(() => undefined);
      auditToolCall({
        toolName,
        engine: "datafast",
        durationMs: Date.now() - startedAt,
        success,
        workspaceId: getWorkspaceIdPlaceholder(),
      });
    }
  });
}
