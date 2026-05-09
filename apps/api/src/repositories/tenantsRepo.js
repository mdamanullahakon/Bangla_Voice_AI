import { query, shouldUseMemoryFallback } from "../db.js";
import crypto from "crypto";

const inMemoryTenants = new Map();
const inMemoryKeys = new Map();

function initMemoryFallback() {
  if (inMemoryTenants.size === 0) {
    const defaultTenant = {
      id: "default-tenant-0000",
      name: "Default Tenant",
      createdAt: new Date().toISOString()
    };
    inMemoryTenants.set(defaultTenant.id, defaultTenant);

    const defaultKey = process.env.INTERNAL_API_KEY || "dev-api-key";
    const hashedKey = hashKey(defaultKey);
    inMemoryKeys.set(hashedKey, {
      tenantId: defaultTenant.id,
      scopes: ["read", "write", "admin"],
      active: true
    });
  }
}

function hashKey(key) {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export function hasScope(scopes, requiredScope) {
  if (!scopes) return false;
  if (scopes.includes("admin")) return true;
  return scopes.includes(requiredScope);
}

export async function resolveApiKey(key) {
  const hashedKey = hashKey(key);
  initMemoryFallback();

  if (shouldUseMemoryFallback()) {
    const keyData = inMemoryKeys.get(hashedKey);
    if (!keyData || !keyData.active) return null;
    const tenant = inMemoryTenants.get(keyData.tenantId);
    if (!tenant) return null;
    return { id: tenant.id, name: tenant.name, scopes: keyData.scopes };
  }

  try {
    const result = await query(
      `select t.id, t.name, ak.scopes
       from api_keys ak
       join tenants t on t.id = ak.tenant_id
       where ak.key_hash = $1 and ak.active = true
       limit 1`,
      [hashedKey]
    );

    if (result.rowCount === 0) return null;
    return { id: result.rows[0].id, name: result.rows[0].name, scopes: result.rows[0].scopes };
  } catch {
    const keyData = inMemoryKeys.get(hashedKey);
    if (!keyData || !keyData.active) return null;
    const tenant = inMemoryTenants.get(keyData.tenantId);
    return tenant ? { id: tenant.id, name: tenant.name, scopes: keyData.scopes } : null;
  }
}

export async function createTenant(name) {
  if (shouldUseMemoryFallback()) {
    initMemoryFallback();
    const tenant = { id: crypto.randomUUID(), name, createdAt: new Date().toISOString() };
    inMemoryTenants.set(tenant.id, tenant);
    return tenant;
  }

  const result = await query(
    "insert into tenants (name) values ($1) returning *",
    [name]
  );
  return result.rows[0];
}

export async function generateApiKey(tenantId, name, scopes = ["read", "write"]) {
  const rawKey = `vapi_${crypto.randomUUID()}`;
  const hashedKey = hashKey(rawKey);

  if (shouldUseMemoryFallback()) {
    initMemoryFallback();
    inMemoryKeys.set(hashedKey, { tenantId, scopes, active: true });
    return { rawKey, name, scopes };
  }

  await query(
    "insert into api_keys (tenant_id, key_hash, name, scopes) values ($1, $2, $3, $4)",
    [tenantId, hashedKey, name, JSON.stringify(scopes)]
  );
  return { rawKey, name, scopes };
}
