import { getRedisClient, redisGet, redisSet, redisDelete } from "./redis.js";
import logger from "./logger.js";

export class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.redisAvailable = false;
    this.sessionTtl = parseInt(process.env.SESSION_TTL_SECONDS) || 86400;

    (async () => {
      const client = await getRedisClient();
      this.redisAvailable = !!client;
      if (this.redisAvailable) logger.info("[SessionManager] Using Redis for session storage");
    })();
  }

  async createSession(id, config) {
    const session = {
      id,
      ...config,
      status: 'active',
      metadata: {},
      createdAt: new Date()
    };

    if (this.redisAvailable) {
      await redisSet(`session:${id}`, session, this.sessionTtl);
    }
    this.sessions.set(id, session);
    return session;
  }

  async getSession(id) {
    if (this.redisAvailable) {
      const cached = await redisGet(`session:${id}`);
      if (cached) return cached;
    }
    return this.sessions.get(id);
  }

  async removeSession(id) {
    const session = this.sessions.get(id) || await redisGet(`session:${id}`);
    if (session) {
      session.status = 'ended';
      session.endedAt = new Date();
      if (this.redisAvailable) {
        await redisSet(`session:${id}`, session, this.sessionTtl);
        setTimeout(async () => await redisDelete(`session:${id}`), 5000);
      }
      this.sessions.delete(id);
    }
  }

  getActiveCount() {
    let count = 0;
    for (const [, s] of this.sessions) {
      if (s.status === 'active') count++;
    }
    return count;
  }

  getAllActive() {
    const active = [];
    for (const [, s] of this.sessions) {
      if (s.status === 'active') active.push(s);
    }
    return active;
  }
}
