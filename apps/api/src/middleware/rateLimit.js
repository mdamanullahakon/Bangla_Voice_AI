import { getRedisClient, redisIncr } from "../services/redis.js";

const MAX_MAP_SIZE = 10000;

export function rateLimit(options = {}) {
  const windows = new Map();
  const windowMs = options.windowMs || 60000;
  const max = options.max || 100;
  const message = options.message || { error: "Too many requests, please try again later" };
  let redisAvailable = false;

  const cleanup = setInterval(() => {
    const now = Date.now();
    if (windows.size > MAX_MAP_SIZE * 0.9) {
      const entries = [...windows.entries()];
      entries.sort((a, b) => b[1].start - a[1].start);
      const toKeep = entries.slice(0, Math.floor(MAX_MAP_SIZE * 0.7));
      windows.clear();
      for (const [k, v] of toKeep) {
        windows.set(k, v);
      }
    }
    for (const [key, w] of windows) {
      if (now - w.start > 120000) {
        windows.delete(key);
      }
    }
  }, 60000);

  if (cleanup.unref) cleanup.unref();

  (async () => {
    const client = await getRedisClient();
    redisAvailable = !!client;
  })();

  return async (req, res, next) => {
    const key = req.ip || req.headers["x-forwarded-for"] || "unknown";
    const redisKey = `ratelimit:${key}`;
    const now = Date.now();

    if (redisAvailable) {
      try {
        const ttlSeconds = Math.ceil(windowMs / 1000);
        const count = await redisIncr(redisKey, ttlSeconds);
        if (count !== null) {
          res.set("X-RateLimit-Limit", String(max));
          res.set("X-RateLimit-Remaining", String(Math.max(0, max - count)));
          res.set("X-RateLimit-Reset", String(Math.ceil((now + windowMs) / 1000)));

          if (count > max) {
            res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
            return res.status(429).json(message);
          }
          return next();
        }
      } catch {
        redisAvailable = false;
      }
    }

    let w = windows.get(key);
    if (!w || now - w.start > windowMs) {
      w = { start: now, count: 0 };
      windows.set(key, w);
    }

    w.count++;

    res.set("X-RateLimit-Limit", String(max));
    res.set("X-RateLimit-Remaining", String(Math.max(0, max - w.count)));
    res.set("X-RateLimit-Reset", String(Math.ceil((w.start + windowMs) / 1000)));

    if (w.count > max) {
      res.set("Retry-After", String(Math.ceil((w.start + windowMs - now) / 1000)));
      return res.status(429).json(message);
    }

    next();
  };
}
