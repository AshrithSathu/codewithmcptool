import type { Integration } from "../types.js";
import { createDatafastAdapter } from "./adapter.js";
import { loadDatafastConfig } from "./config.js";
import { registerDatafastTools } from "./tools.js";

const envConfig = loadDatafastConfig();
const envAdapter = createDatafastAdapter(envConfig);

export const datafastIntegration: Integration = {
  name: "datafast",

  registerTools(server) {
    registerDatafastTools(server, envConfig);
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
