import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createGcpLoggingAdapter } from "../src/integrations/gcp-logging/adapter.js";
import { loadGcpLoggingConfigFromHeaders } from "../src/integrations/gcp-logging/config.js";
import type { GcpLoggingConfig } from "../src/integrations/gcp-logging/config.js";

const fetchMock = vi.fn();

globalThis.fetch = fetchMock;

function createConfig(overrides: Partial<GcpLoggingConfig> = {}): GcpLoggingConfig {
  return {
    apiBase: "https://logging.googleapis.com",
    projectId: "my-project",
    location: "global",
    accessToken: "ya29.real_token",
    scopes: ["https://www.googleapis.com/auth/logging.read"],
    maxResults: 50,
    timeoutMs: 1_000,
    ...overrides,
  };
}

function mockJson(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

function lastFetchCall() {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");

  const init = call[1] as RequestInit;

  return {
    url: new URL(String(call[0])),
    init,
    body: init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined,
  };
}

describe("gcp logging adapter", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  test("uses bearer auth and maps entries:list request bodies", async () => {
    mockJson({ entries: [{ textPayload: "failed" }] });

    const result = await createGcpLoggingAdapter(createConfig()).listLogEntries({
      filter: 'resource.type = "cloud_run_revision"',
      startTime: "2026-05-08T00:00:00Z",
      minSeverity: "ERROR",
      pageSize: 500,
    });

    expect(result).toEqual({ entries: [{ textPayload: "failed" }] });

    const { url, init, body } = lastFetchCall();
    expect(url.toString()).toBe("https://logging.googleapis.com/v2/entries:list");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer ya29.real_token");
    expect(body).toMatchObject({
      resourceNames: ["projects/my-project"],
      filter: '(resource.type = "cloud_run_revision") AND timestamp >= "2026-05-08T00:00:00Z" AND severity >= "ERROR"',
      orderBy: "timestamp desc",
      pageSize: 50,
    });
  });

  test("maps log names, buckets, views, metrics, and descriptors to REST paths", async () => {
    mockJson({ logNames: ["projects/my-project/logs/run.googleapis.com%2Fstdout"] });
    await createGcpLoggingAdapter(createConfig()).listLogNames({ pageSize: 5 });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/logs?pageSize=5");

    mockJson({ buckets: [] });
    await createGcpLoggingAdapter(createConfig()).listBuckets({ location: "-" });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/locations/-/buckets?pageSize=50");

    mockJson({ name: "projects/my-project/locations/global/buckets/_Default" });
    await createGcpLoggingAdapter(createConfig()).getBucket({ bucketId: "_Default" });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/locations/global/buckets/_Default");

    mockJson({ views: [] });
    await createGcpLoggingAdapter(createConfig()).listViews({ bucketId: "_Default", pageSize: 10 });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/locations/global/buckets/_Default/views?pageSize=10");

    mockJson({ name: "projects/my-project/locations/global/buckets/_Default/views/_AllLogs" });
    await createGcpLoggingAdapter(createConfig()).getView({ bucketId: "_Default", viewId: "_AllLogs" });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/locations/global/buckets/_Default/views/_AllLogs");

    mockJson({ metrics: [] });
    await createGcpLoggingAdapter(createConfig()).listLogMetrics({ pageSize: 3 });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/projects/my-project/metrics?pageSize=3");

    mockJson({ resourceDescriptors: [] });
    await createGcpLoggingAdapter(createConfig()).listMonitoredResourceDescriptors({ pageSize: 2 });
    expect(lastFetchCall().url.toString()).toBe("https://logging.googleapis.com/v2/monitoredResourceDescriptors?pageSize=2");
  });

  test("can mint access tokens from request-scoped service account keys", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
    const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const serviceAccountKey = {
      client_email: "logger@example.iam.gserviceaccount.com",
      private_key: privateKeyPem,
      token_uri: "https://oauth2.googleapis.com/token",
      project_id: "sa-project",
    };
    const config = loadGcpLoggingConfigFromHeaders({
      "x-gcp-logging-service-account-key-base64": Buffer.from(JSON.stringify(serviceAccountKey)).toString("base64"),
    });
    mockJson({ access_token: "ya29.minted_token", token_type: "Bearer", expires_in: 3600 });
    mockJson({ logNames: [] });

    await createGcpLoggingAdapter(config).listLogNames({ pageSize: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const tokenCall = fetchMock.mock.calls[0];
    expect(String(tokenCall[0])).toBe("https://oauth2.googleapis.com/token");
    const tokenBody = tokenCall[1]?.body as URLSearchParams;
    expect(tokenBody.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(tokenBody.get("assertion")?.split(".")).toHaveLength(3);

    const { url, init } = lastFetchCall();
    expect(url.toString()).toBe("https://logging.googleapis.com/v2/projects/sa-project/logs?pageSize=1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer ya29.minted_token");
  });

  test("ignores generated access token placeholders", () => {
    const config = loadGcpLoggingConfigFromHeaders({
      "x-gcp-project-id": "my-project",
      "x-gcp-access-token": "ya29...",
    });

    expect(config.accessToken).toBeUndefined();
  });
});
