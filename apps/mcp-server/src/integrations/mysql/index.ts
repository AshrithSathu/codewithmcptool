import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createMysqlAdapter } from "./adapter.js";
import { loadMysqlConfig, loadMysqlConfigFromHeaders } from "./config.js";
import { getToolRequestHeaders } from "../../server/request-context.js";

const envAdapter = createMysqlAdapter(loadMysqlConfig());

export const mysqlIntegration: Integration = {
  name: "mysql",

  registerTools(server) {
    registerSqlQueryTool(server, {
      engine: "mysql",
      createAdapter(extra) {
        return createMysqlAdapter(loadMysqlConfigFromHeaders(getToolRequestHeaders(extra)));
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
