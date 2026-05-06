import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createPostgresAdapter } from "./adapter.js";
import { loadPostgresConfig } from "./config.js";

const adapter = createPostgresAdapter(loadPostgresConfig());

export const postgresIntegration: Integration = {
  name: "postgres",

  registerTools(server) {
    registerSqlQueryTool(server, adapter);
  },

  healthCheck() {
    return adapter.healthCheck();
  },

  close() {
    return adapter.close();
  },
};
