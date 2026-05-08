import { Pool, type PoolConfig, type QueryResultRow } from "pg";
import type { QueryResult, SqlAdapter } from "../types.js";
import { addLimitIfMissing } from "../../security/sql-policy.js";
import { isPostgresConfigured, type PostgresConfig } from "./config.js";

export function createPostgresAdapter(config: PostgresConfig): SqlAdapter {
  let pool: Pool | null = null;

  function assertConfigured() {
    if (!isPostgresConfigured(config)) {
      throw new Error(
        "Postgres is not configured. Set POSTGRES_URL or POSTGRES_HOST, POSTGRES_DATABASE, and POSTGRES_USER.",
      );
    }
  }

  function getPool() {
    assertConfigured();

    if (!pool) {
      const poolConfig: PoolConfig = {
        max: config.maxConnections,
        statement_timeout: config.queryTimeoutMs,
        ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
        application_name: "mcp-saas-postgres",
      };

      pool = new Pool(
        config.connectionString
          ? {
              ...poolConfig,
              connectionString: config.connectionString,
            }
          : {
              ...poolConfig,
              host: config.host,
              port: config.port,
              database: config.database,
              user: config.user,
              password: config.password,
            },
      );
    }

    return pool;
  }

  return {
    engine: "postgres",

    async executeReadOnly(query, params, limit): Promise<QueryResult> {
      const client = await getPool().connect();

      try {
        await client.query("BEGIN READ ONLY");

        const finalQuery = addLimitIfMissing(query, limit);
        const result = await client.query<QueryResultRow>(finalQuery, params ? [...params] : undefined);

        await client.query("COMMIT");

        return {
          rowCount: result.rowCount ?? result.rows.length,
          rows: result.rows,
          fields: result.fields.map((field) => ({
            name: field.name,
            type: field.dataTypeID,
          })),
        };
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },

    async healthCheck() {
      if (!isPostgresConfigured(config)) return false;

      const result = await getPool().query<{ connected: number }>("SELECT 1 AS connected");
      return result.rows[0]?.connected === 1;
    },

    async close() {
      if (!pool) return;

      await pool.end();
      pool = null;
    },
  };
}
