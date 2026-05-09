import pg from "pg";
const pool = new pg.Pool({ connectionString: "postgresql://postgres:postgres@localhost:5432/bangla_voice_ai" });
try {
  const result = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
  console.log("Tables:", result.rows.map(r => r.table_name).join(", "));
  if (result.rows.length === 0) console.log("NO TABLES FOUND");
} catch(e) { console.error("Error:", e.message); }
await pool.end();
