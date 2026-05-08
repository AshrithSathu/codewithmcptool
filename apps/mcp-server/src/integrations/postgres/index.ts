import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createPostgresAdapter } from "./adapter.js";
import { loadPostgresConfig, loadPostgresConfigFromHeaders } from "./config.js";
import { getToolRequestHeaders } from "../../server/request-context.js";

const envAdapter = createPostgresAdapter(loadPostgresConfig());

export const postgresIntegration: Integration = {
  name: "postgres",

  registerTools(server) {
    registerSqlQueryTool(server, {
      engine: "postgres",
      createAdapter(extra) {
        return createPostgresAdapter(loadPostgresConfigFromHeaders(getToolRequestHeaders(extra)));
      },
    });
  },

  healthCheck() {
    return envAdapter.healthCheck();
  },

  close() {
    return envAdapter.close();
  },
};
