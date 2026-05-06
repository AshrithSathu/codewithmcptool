export const REDIS_READ_ONLY_COMMANDS = [
  "DBSIZE",
  "DUMP",
  "ECHO",
  "EXISTS",
  "GET",
  "GETRANGE",
  "HGET",
  "HGETALL",
  "HEXISTS",
  "HKEYS",
  "HLEN",
  "HMGET",
  "HSCAN",
  "HVALS",
  "INFO",
  "KEYS",
  "LINDEX",
  "LLEN",
  "LRANGE",
  "MGET",
  "PING",
  "PTTL",
  "SCAN",
  "SCARD",
  "SISMEMBER",
  "SMEMBERS",
  "SRANDMEMBER",
  "SSCAN",
  "STRLEN",
  "TIME",
  "TTL",
  "TYPE",
  "ZCARD",
  "ZCOUNT",
  "ZRANGE",
  "ZRANGEBYSCORE",
  "ZRANK",
  "ZREVRANK",
  "ZSCAN",
  "ZSCORE",
] as const;

export const REDIS_FORBIDDEN_COMMANDS = [
  "APPEND",
  "BGREWRITEAOF",
  "BGSAVE",
  "BLMOVE",
  "BLMPOP",
  "BLPOP",
  "BRPOP",
  "BRPOPLPUSH",
  "CALL",
  "CONFIG",
  "COPY",
  "DECR",
  "DECRBY",
  "DEL",
  "EVAL",
  "EVALSHA",
  "EXPIRE",
  "EXPIREAT",
  "FLUSHALL",
  "FLUSHDB",
  "FUNCTION",
  "GETDEL",
  "GETEX",
  "GETSET",
  "HDEL",
  "HINCRBY",
  "HINCRBYFLOAT",
  "HMSET",
  "HSET",
  "HSETNX",
  "INCR",
  "INCRBY",
  "INCRBYFLOAT",
  "LINSERT",
  "LMOVE",
  "LMPOP",
  "LPOP",
  "LPUSH",
  "LPUSHX",
  "LREM",
  "LSET",
  "LTRIM",
  "MIGRATE",
  "MOVE",
  "MSET",
  "MSETNX",
  "PERSIST",
  "PEXPIRE",
  "PEXPIREAT",
  "PFADD",
  "PFMERGE",
  "PSETEX",
  "PUBLISH",
  "PUBSUB",
  "RENAME",
  "RENAMENX",
  "RESTORE",
  "RPOP",
  "RPOPLPUSH",
  "RPUSH",
  "RPUSHX",
  "SADD",
  "SAVE",
  "SCRIPT",
  "SDIFFSTORE",
  "SET",
  "SETEX",
  "SETNX",
  "SETRANGE",
  "SHUTDOWN",
  "SINTERSTORE",
  "SMOVE",
  "SORT",
  "SPOP",
  "SREM",
  "SUNIONSTORE",
  "SWAPDB",
  "UNLINK",
  "XADD",
  "XACK",
  "XCLAIM",
  "XDEL",
  "XGROUP",
  "XREADGROUP",
  "XTRIM",
  "ZADD",
  "ZDIFFSTORE",
  "ZINCRBY",
  "ZINTERSTORE",
  "ZINTERCARD",
  "ZMPOP",
  "ZPOPMAX",
  "ZPOPMIN",
  "ZRANDMEMBER",
  "ZREM",
  "ZREMRANGEBYLEX",
  "ZREMRANGEBYRANK",
  "ZREMRANGEBYSCORE",
  "ZUNIONSTORE",
] as const;

export const REDIS_READ_ONLY_COMMAND_SET = new Set<string>(REDIS_READ_ONLY_COMMANDS);
export const REDIS_FORBIDDEN_COMMAND_SET = new Set<string>(REDIS_FORBIDDEN_COMMANDS);

export type RedisValidationResult =
  | { isValid: true; command: string }
  | { isValid: false; error: string };

export function validateReadOnlyRedisCommand(command: string): RedisValidationResult {
  if (!command || typeof command !== "string") {
    return { isValid: false, error: "Command must be a non-empty string." };
  }

  const normalizedCommand = command.trim().toUpperCase();

  if (!normalizedCommand) {
    return { isValid: false, error: "Command cannot be empty." };
  }

  if (REDIS_FORBIDDEN_COMMAND_SET.has(normalizedCommand)) {
    return {
      isValid: false,
      error: `Command '${normalizedCommand}' is forbidden. Only read operations are allowed.`,
    };
  }

  if (!REDIS_READ_ONLY_COMMAND_SET.has(normalizedCommand)) {
    return {
      isValid: false,
      error: `Command '${normalizedCommand}' is not in the allowed read-only command list.`,
    };
  }

  return { isValid: true, command: normalizedCommand };
}
