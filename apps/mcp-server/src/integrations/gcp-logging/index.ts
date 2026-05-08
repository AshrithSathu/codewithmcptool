import type { Integration } from "../types.js";
import { createGcpLoggingAdapter } from "./adapter.js";
import { loadGcpLoggingConfig } from "./config.js";
import { registerGcpLoggingTools } from "./tools.js";

const config = loadGcpLoggingConfig();
const envAdapter = createGcpLoggingAdapter(config);

export const gcpLoggingIntegration: Integration = {
  name: "gcp-logging",

  registerTools(server) {
    registerGcpLoggingTools(server, config);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
