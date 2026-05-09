import { readFileSync } from "fs";
import pg from "pg";
const pool = new pg.Pool({ connectionString: "postgresql://postgres:postgres@localhost:5432/bangla_voice_ai" });
const sql = readFileSync("db/schema.sql", "utf8");

// Try to create vector extension, ignore if not available
try {
  await pool.query("CREATE EXTENSION IF NOT EXISTS vector");
  console.log("Vector extension loaded or already exists");
} catch(e) {
  console.log("Vector extension not available, will modify schema");
}

// Remove vector-related lines from SQL if extension isn't available
const cleanedSql = sql.replace(/embedding vector\(\d+\)/g, "embedding text");

try {
  await pool.query(cleanedSql);
  console.log("Schema applied successfully");
} catch(e) {
  console.error("Error:", e.message);
}
await pool.end();
