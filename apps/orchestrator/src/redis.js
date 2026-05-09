let redisClient = null;
import logger from './logger.js';

function isRedisConfigured() {
  return !!(process.env.REDIS_URL || process.env.REDIS_HOST);
}

export async function getRedisClient() {
  if (redisClient) return redisClient;
  if (!isRedisConfigured()) return null;

  try {
    const { createClient } = await import("redis");
    const url = process.env.REDIS_URL || `redis://${process.env.REDIS_HOST || "localhost"}:${process.env.REDIS_PORT || 6379}`;
    redisClient = createClient({ url });
    redisClient.on("error", (err) => logger.error("[redis] Client error:", err.message));
    await redisClient.connect();
    logger.info("[redis] Connected");
    return redisClient;
  } catch {
    logger.warn("[redis] Not available, falling back to in-memory");
    return null;
  }
}

export async function redisGet(key) {
  const client = await getRedisClient();
  if (!client) return null;
  try {
    const val = await client.get(key);
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

export async function redisSet(key, value, ttlSeconds = null) {
  const client = await getRedisClient();
  if (!client) return false;
  try {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await client.setEx(key, ttlSeconds, serialized);
    } else {
      await client.set(key, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

export async function redisDelete(key) {
  const client = await getRedisClient();
  if (!client) return false;
  try {
    await client.del(key);
    return true;
  } catch {
    return false;
  }
}
