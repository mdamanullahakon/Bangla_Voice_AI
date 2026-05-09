import { query, shouldUseMemoryFallback } from "../db.js";

const inMemoryIntegrations = new Map();
const inMemorySyncLogs = new Map();

function mapIntegration(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    provider: row.provider,
    name: row.name,
    credentials: row.credentials || {},
    config: row.config || {},
    status: row.status,
    lastSyncAt: row.last_sync_at,
    lastSyncStatus: row.last_sync_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSyncLog(row) {
  return {
    id: row.id,
    integrationId: row.integration_id,
    tenantId: row.tenant_id,
    syncType: row.sync_type,
    direction: row.direction,
    status: row.status,
    recordsProcessed: row.records_processed,
    recordsFailed: row.records_failed,
    errorDetails: row.error_details,
    startedAt: row.started_at,
    completedAt: row.completed_at
  };
}

export async function createIntegration(data) {
  if (shouldUseMemoryFallback()) {
    const id = crypto.randomUUID();
    const entry = {
      id,
      tenant_id: data.tenantId,
      provider: data.provider,
      name: data.name,
      credentials: data.credentials || {},
      config: data.config || {},
      status: "disconnected",
      last_sync_at: null,
      last_sync_status: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (!inMemoryIntegrations.has(data.tenantId)) {
      inMemoryIntegrations.set(data.tenantId, []);
    }
    inMemoryIntegrations.get(data.tenantId).push(entry);
    return mapIntegration(entry);
  }

  const result = await query(
    `INSERT INTO crm_integrations (tenant_id, provider, name, credentials, config)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, provider) DO UPDATE SET
       credentials = EXCLUDED.credentials,
       config = EXCLUDED.config,
       name = EXCLUDED.name,
       updated_at = NOW()
     RETURNING *`,
    [data.tenantId, data.provider, data.name, JSON.stringify(data.credentials || {}), JSON.stringify(data.config || {})]
  );
  return mapIntegration(result.rows[0]);
}

export async function listIntegrations(tenantId) {
  if (shouldUseMemoryFallback()) {
    return (inMemoryIntegrations.get(tenantId) || []).map(mapIntegration);
  }

  const result = await query(
    `SELECT * FROM crm_integrations WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId]
  );
  return result.rows.map(mapIntegration);
}

export async function getIntegration(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const list = inMemoryIntegrations.get(tenantId) || [];
    return mapIntegration(list.find(i => i.id === id));
  }

  const result = await query(
    `SELECT * FROM crm_integrations WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId]
  );
  if (result.rows.length === 0) return null;
  return mapIntegration(result.rows[0]);
}

export async function updateIntegration(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const list = inMemoryIntegrations.get(tenantId) || [];
    const idx = list.findIndex(i => i.id === id);
    if (idx === -1) return null;
    if (updates.credentials) list[idx].credentials = updates.credentials;
    if (updates.config) list[idx].config = updates.config;
    if (updates.name) list[idx].name = updates.name;
    if (updates.status) list[idx].status = updates.status;
    if (updates.last_sync_at) list[idx].last_sync_at = updates.last_sync_at;
    if (updates.last_sync_status) list[idx].last_sync_status = updates.last_sync_status;
    list[idx].updated_at = new Date().toISOString();
    return mapIntegration(list[idx]);
  }

  const fields = [];
  const values = [];
  let idx = 1;

  if (updates.credentials !== undefined) { fields.push(`credentials = $${idx++}`); values.push(JSON.stringify(updates.credentials)); }
  if (updates.config !== undefined) { fields.push(`config = $${idx++}`); values.push(JSON.stringify(updates.config)); }
  if (updates.name !== undefined) { fields.push(`name = $${idx++}`); values.push(updates.name); }
  if (updates.status !== undefined) { fields.push(`status = $${idx++}`); values.push(updates.status); }
  if (updates.lastSyncAt !== undefined) { fields.push(`last_sync_at = $${idx++}`); values.push(updates.lastSyncAt); }
  if (updates.lastSyncStatus !== undefined) { fields.push(`last_sync_status = $${idx++}`); values.push(updates.lastSyncStatus); }
  if (fields.length === 0) return getIntegration(id, tenantId);

  fields.push(`updated_at = NOW()`);
  const result = await query(
    `UPDATE crm_integrations SET ${fields.join(", ")} WHERE id = $${idx} AND tenant_id = $${idx + 1} RETURNING *`,
    [...values, id, tenantId]
  );
  if (result.rows.length === 0) return null;
  return mapIntegration(result.rows[0]);
}

export async function deleteIntegration(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const list = inMemoryIntegrations.get(tenantId) || [];
    const idx = list.findIndex(i => i.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    return true;
  }

  const result = await query(
    `DELETE FROM crm_integrations WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [id, tenantId]
  );
  return result.rows.length > 0;
}

export async function createSyncLog(data) {
  if (shouldUseMemoryFallback()) {
    const id = crypto.randomUUID();
    const entry = {
      id,
      integration_id: data.integrationId,
      tenant_id: data.tenantId,
      sync_type: data.syncType,
      direction: data.direction || "import",
      status: "running",
      records_processed: 0,
      records_failed: 0,
      error_details: null,
      started_at: new Date().toISOString(),
      completed_at: null
    };
    if (!inMemorySyncLogs.has(data.tenantId)) {
      inMemorySyncLogs.set(data.tenantId, []);
    }
    inMemorySyncLogs.get(data.tenantId).push(entry);
    return mapSyncLog(entry);
  }

  const result = await query(
    `INSERT INTO crm_sync_logs (integration_id, tenant_id, sync_type, direction)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [data.integrationId, data.tenantId, data.syncType, data.direction || "import"]
  );
  return mapSyncLog(result.rows[0]);
}

export async function completeSyncLog(id, tenantId, result) {
  if (shouldUseMemoryFallback()) {
    const list = inMemorySyncLogs.get(tenantId) || [];
    const entry = list.find(l => l.id === id);
    if (!entry) return null;
    entry.status = result.status || "completed";
    entry.records_processed = result.recordsProcessed || 0;
    entry.records_failed = result.recordsFailed || 0;
    entry.error_details = result.errorDetails || null;
    entry.completed_at = new Date().toISOString();
    return mapSyncLog(entry);
  }

  const res = await query(
    `UPDATE crm_sync_logs
     SET status = $1, records_processed = $2, records_failed = $3, error_details = $4, completed_at = NOW()
     WHERE id = $5 AND tenant_id = $6 RETURNING *`,
    [result.status || "completed", result.recordsProcessed || 0, result.recordsFailed || 0,
     result.errorDetails ? JSON.stringify(result.errorDetails) : null, id, tenantId]
  );
  if (res.rows.length === 0) return null;
  return mapSyncLog(res.rows[0]);
}

export async function listSyncLogs(integrationId, tenantId, limit = 20) {
  if (shouldUseMemoryFallback()) {
    const all = inMemorySyncLogs.get(tenantId) || [];
    return all.filter(l => l.integration_id === integrationId).slice(0, limit).map(mapSyncLog);
  }

  const result = await query(
    `SELECT * FROM crm_sync_logs
     WHERE integration_id = $1 AND tenant_id = $2
     ORDER BY started_at DESC LIMIT $3`,
    [integrationId, tenantId, limit]
  );
  return result.rows.map(mapSyncLog);
}
