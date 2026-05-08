import type { Integration } from "../types.js";
import { createMongodbAdapter } from "./adapter.js";
import { loadMongodbConfig } from "./config.js";
import { registerMongodbTools } from "./tools.js";

const envAdapter = createMongodbAdapter(loadMongodbConfig());

export const mongodbIntegration: Integration = {
  name: "mongodb",

  registerTools(server) {
    registerMongodbTools(server);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
