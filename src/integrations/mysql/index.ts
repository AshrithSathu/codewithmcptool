import type { Integration } from "../types.js";
import { registerSqlQueryTool } from "../shared/register-sql-query-tool.js";
import { createMysqlAdapter } from "./adapter.js";
import { loadMysqlConfig } from "./config.js";

const adapter = createMysqlAdapter(loadMysqlConfig());

export const mysqlIntegration: Integration = {
  name: "mysql",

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
