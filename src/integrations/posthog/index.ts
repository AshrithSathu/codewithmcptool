import type { Integration } from "../types.js";
import { createPosthogAdapter } from "./adapter.js";
import { loadPosthogConfig } from "./config.js";
import { registerPosthogTools } from "./tools.js";

const config = loadPosthogConfig();
const envAdapter = createPosthogAdapter(config);

export const posthogIntegration: Integration = {
  name: "posthog",

  registerTools(server) {
    registerPosthogTools(server, config);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
