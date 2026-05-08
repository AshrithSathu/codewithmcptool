import mysql, { type Pool, type PoolOptions, type RowDataPacket } from "mysql2/promise";
import type { QueryResult, SqlAdapter } from "../types.js";
import { addLimitIfMissing } from "../../security/sql-policy.js";
import { isMysqlConfigured, type MysqlConfig } from "./config.js";

type MysqlRow = RowDataPacket & Record<string, unknown>;

export function createMysqlAdapter(config: MysqlConfig): SqlAdapter {
  let pool: Pool | null = null;

  function assertConfigured() {
    if (!isMysqlConfigured(config)) {
      throw new Error("MySQL is not configured. Set MYSQL_URL or MYSQL_HOST, MYSQL_DATABASE, and MYSQL_USER.");
    }
  }

  function getPool() {
    assertConfigured();

    if (!pool) {
      const poolConfig: PoolOptions = {
        connectionLimit: config.maxConnections,
        connectTimeout: config.queryTimeoutMs,
        ssl: config.ssl ? {} : undefined,
        waitForConnections: true,
      };

      pool = mysql.createPool(
        config.connectionString
          ? {
              ...poolConfig,
              uri: config.connectionString,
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
    engine: "mysql",

    async executeReadOnly(query, params, limit): Promise<QueryResult> {
      const connection = await getPool().getConnection();

      try {
        await connection.query("SET SESSION TRANSACTION READ ONLY");
        await connection.beginTransaction();

        const finalQuery = addLimitIfMissing(query, limit);
        const [rows, fields] = await connection.query<MysqlRow[]>(
          { sql: finalQuery, timeout: config.queryTimeoutMs },
          params ? [...params] : undefined,
        );

        await connection.commit();

        return {
          rowCount: rows.length,
          rows: rows as Record<string, unknown>[],
          fields: fields.map((field) => ({
            name: field.name,
            type: field.type,
          })),
        };
      } catch (error) {
        await connection.rollback().catch(() => undefined);
        throw error;
      } finally {
        connection.release();
      }
    },

    async healthCheck() {
      if (!isMysqlConfigured(config)) return false;

      const [rows] = await getPool().query<RowDataPacket[]>("SELECT 1 AS connected");
      return Array.isArray(rows) && Number(rows[0]?.connected) === 1;
    },

    async close() {
      if (!pool) return;

      await pool.end();
      pool = null;
    },
  };
}
