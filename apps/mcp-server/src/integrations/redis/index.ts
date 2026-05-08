import type { Integration } from "../types.js";
import { createRedisAdapter } from "./adapter.js";
import { loadRedisConfig } from "./config.js";
import { registerRedisTools } from "./tools.js";

const envAdapter = createRedisAdapter(loadRedisConfig());

export const redisIntegration: Integration = {
  name: "redis",

  registerTools(server) {
    registerRedisTools(server);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
