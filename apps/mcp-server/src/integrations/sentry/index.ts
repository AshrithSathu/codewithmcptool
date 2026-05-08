import type { Integration } from "../types.js";
import { createSentryAdapter } from "./adapter.js";
import { loadSentryConfig } from "./config.js";
import { registerSentryTools } from "./tools.js";

const config = loadSentryConfig();
const envAdapter = createSentryAdapter(config);

export const sentryIntegration: Integration = {
  name: "sentry",

  registerTools(server) {
    registerSentryTools(server, config);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
