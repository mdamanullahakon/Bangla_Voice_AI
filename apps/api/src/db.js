import pg from "pg";

const { Pool } = pg;

let pool = null;
let runtimeDbUnavailable = false;
let recoveryCheckInterval = null;

function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;

  pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false
  });

  pool.on("error", (err) => {
    console.error("[db] Unexpected pool error:", err.message);
    runtimeDbUnavailable = true;
  });

  startRecoveryCheck();
  return pool;
}

function startRecoveryCheck() {
  if (recoveryCheckInterval) return;
  recoveryCheckInterval = setInterval(async () => {
    if (!runtimeDbUnavailable) return;
    try {
      const testPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 1,
        connectionTimeoutMillis: 3000
      });
      await testPool.query("SELECT 1");
      await testPool.end();
      console.log("[db] PostgreSQL recovered, re-enabling database connections");
      runtimeDbUnavailable = false;
      pool = null;
      getPool();
    } catch {
    }
  }, 30000);
  recoveryCheckInterval.unref();
}

export function getDbHealth() {
  if (runtimeDbUnavailable) {
    return { mode: "memory-fallback", connected: false, reason: "db_unreachable" };
  }
  if (!process.env.DATABASE_URL) {
    return { mode: "memory-fallback", connected: false };
  }
  const currentPool = pool;
  if (!currentPool) {
    return { mode: "postgres", connected: true };
  }
  return { mode: "postgres", connected: true };
}

export function shouldUseMemoryFallback() {
  return !process.env.DATABASE_URL || runtimeDbUnavailable;
}

function isConnectionError(error) {
  if (!error) return false;
  if (error.code === "ECONNREFUSED") return true;
  if (Array.isArray(error.errors)) {
    return error.errors.some((item) => item?.code === "ECONNREFUSED");
  }
  return false;
}

export async function query(text, params = []) {
  const resolvedPool = getPool();
  if (!resolvedPool) {
    throw new Error("DATABASE_URL not configured.");
  }

  try {
    return await resolvedPool.query(text, params);
  } catch (error) {
    if (isConnectionError(error)) {
      runtimeDbUnavailable = true;
    }
    throw error;
  }
}
