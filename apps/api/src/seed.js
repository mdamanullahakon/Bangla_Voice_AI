import { query } from "./db.js";
import dotenv from "dotenv";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);
dotenv.config({ path: path.resolve(currentDirPath, "../.env") });

const DEFAULT_TENANT_ID = "default-tenant-0000";

async function seed() {
  try {
    const isProduction = process.env.NODE_ENV === "production";

    if (isProduction && !process.env.SEED_API_KEY) {
      console.log("[seed] Skipping default key seed in production. Set SEED_API_KEY to create one.");
      return;
    }

    const defaultKey = process.env.SEED_API_KEY || "dev-api-key";
    const keyName = isProduction ? "Production Seed Key" : "Default Key";

    await query(
      "insert into tenants (id, name) values ($1, $2) on conflict (id) do nothing",
      [DEFAULT_TENANT_ID, "Default Tenant"]
    );

    const hashedKey = crypto.createHash("sha256").update(defaultKey).digest("hex");
    const scopes = isProduction ? JSON.stringify(["read", "write"]) : JSON.stringify(["read", "write", "admin"]);

    await query(
      `insert into api_keys (tenant_id, key_hash, name, scopes, active)
       values ($1, $2, $3, $4, $5) on conflict (key_hash) do nothing`,
      [DEFAULT_TENANT_ID, hashedKey, keyName, scopes, true]
    );

    console.log(`✅ API key '${isProduction ? "<hidden>" : defaultKey}' seeded (${keyName}).`);
  } catch (err) {
    console.error("❌ Seed failed:", err.message);
    process.exit(1);
  }
}

seed();
