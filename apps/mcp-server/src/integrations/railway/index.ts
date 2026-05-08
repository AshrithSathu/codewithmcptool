import type { Integration } from "../types.js";
import { createRailwayAdapter } from "./adapter.js";
import { loadRailwayConfig } from "./config.js";
import { registerRailwayTools } from "./tools.js";

const config = loadRailwayConfig();
const envAdapter = createRailwayAdapter(config);

export const railwayIntegration: Integration = {
  name: "railway",

  registerTools(server) {
    registerRailwayTools(server, config);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
