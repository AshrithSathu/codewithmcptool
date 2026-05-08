import { createClient, type RedisClientType } from "redis";
import { validateReadOnlyRedisCommand } from "../../security/redis-policy.js";
import { buildRedisUrl, isRedisConfigured, type RedisConfig } from "./config.js";

export interface RedisAdapter {
  engine: "redis";
  executeReadOnly(command: string, args?: readonly string[]): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

export function createRedisAdapter(config: RedisConfig): RedisAdapter {
  let client: RedisClientType | null = null;

  function assertConfigured() {
    if (!isRedisConfigured(config)) {
      throw new Error("Redis is not configured. Set REDIS_URL or REDIS_HOST.");
    }
  }

  async function getClient() {
    assertConfigured();

    if (!client) {
      client = createClient({
        url: buildRedisUrl(config),
        socket: {
          connectTimeout: config.connectTimeoutMs,
        },
      }) as RedisClientType;
      client.on("error", () => undefined);
    }

    if (!client.isOpen) {
      await client.connect();
    }

    return client;
  }

  return {
    engine: "redis",

    async executeReadOnly(command, args = []) {
      const validation = validateReadOnlyRedisCommand(command);

      if (!validation.isValid) {
        throw new Error(validation.error);
      }

      const redis = await getClient();
      return redis.sendCommand([validation.command, ...args]);
    },

    async healthCheck() {
      if (!isRedisConfigured(config)) return false;

      const redis = await getClient();
      return (await redis.ping()) === "PONG";
    },

    async close() {
      if (!client) return;

      if (client.isOpen) {
        await client.quit();
      }

      client = null;
    },
  };
}
