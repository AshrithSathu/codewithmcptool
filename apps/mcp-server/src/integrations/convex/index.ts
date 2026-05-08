import type { Integration } from "../types.js";
import { createConvexClient, getConvexFunctionRef } from "./adapter.js";
import { isConvexConfigured, loadConvexConfig } from "./config.js";
import { registerConvexTools } from "./tools.js";

const config = loadConvexConfig();

export const convexIntegration: Integration = {
  name: "convex",

  registerTools(server) {
    registerConvexTools(server, config);
  },

  async healthCheck() {
    if (!isConvexConfigured(config)) return false;

    const client = createConvexClient(config);
    const fn = getConvexFunctionRef(config.healthFunctionName);
    await client.query(fn as never, {});

    return true;
  },

  close() {
    // ConvexHttpClient uses one-shot HTTP calls and does not require shutdown.
  },
};
