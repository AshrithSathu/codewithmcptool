import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export interface Integration {
  name: string;
  registerTools(server: McpServer): void | Promise<void>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void> | void;
}

export interface QueryResult {
  rowCount: number;
  rows: Record<string, unknown>[];
  fields?: Array<{
    name: string;
    type?: string | number;
  }>;
}

export interface SqlAdapter {
  engine: "postgres" | "mysql";
  executeReadOnly(
    query: string,
    params?: readonly unknown[],
    limit?: number,
  ): Promise<QueryResult>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
