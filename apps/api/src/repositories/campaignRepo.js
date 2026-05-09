import crypto from "crypto";
import { query, shouldUseMemoryFallback } from "../db.js";

const inMemoryCampaigns = new Map();
const inMemoryContacts = new Map();

function mapCampaign(row) {
  return {
    id: row.id, tenantId: row.tenant_id, name: row.name, description: row.description,
    agentId: row.agent_id, squadId: row.squad_id, status: row.status,
    scheduleType: row.schedule_type, scheduledAt: row.scheduled_at,
    dailyLimit: row.daily_limit, dailyCalled: row.daily_called,
    callWindowStart: row.call_window_start, callWindowEnd: row.call_window_end,
    timezone: row.timezone, dncListed: row.dnc_listed || [],
    maxRetries: row.max_retries, retryDelayMinutes: row.retry_delay_minutes,
    totalContacts: row.total_contacts, totalCalled: row.total_called,
    totalConnected: row.total_connected, totalCompleted: row.total_completed,
    createdAt: row.created_at, updatedAt: row.updated_at
  };
}

function mapContact(row) {
  return {
    id: row.id, campaignId: row.campaign_id, tenantId: row.tenant_id,
    phone: row.phone, name: row.name, metadata: row.metadata || {},
    status: row.status, callId: row.call_id,
    attemptedAt: row.attempted_at, calledAt: row.called_at,
    connectedAt: row.connected_at, completedAt: row.completed_at,
    attemptCount: row.attempt_count, lastError: row.last_error,
    createdAt: row.created_at
  };
}

export async function createCampaign(data) {
  if (shouldUseMemoryFallback()) {
    const id = crypto.randomUUID();
    const entry = {
      id, tenant_id: data.tenantId, name: data.name, description: data.description || null,
      agent_id: data.agentId || null, squad_id: data.squadId || null, status: "draft",
      schedule_type: data.scheduleType || "immediate", scheduled_at: data.scheduledAt || null,
      daily_limit: data.dailyLimit || 100, daily_called: 0,
      call_window_start: data.callWindowStart || "09:00", call_window_end: data.callWindowEnd || "21:00",
      timezone: data.timezone || "Asia/Dhaka", dnc_listed: data.dncListed || [],
      max_retries: data.maxRetries || 2, retry_delay_minutes: data.retryDelayMinutes || 60,
      total_contacts: 0, total_called: 0, total_connected: 0, total_completed: 0,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    inMemoryCampaigns.set(id, entry);
    return mapCampaign(entry);
  }

  const result = await query(
    `INSERT INTO campaigns (tenant_id, name, description, agent_id, squad_id, schedule_type, scheduled_at, daily_limit, call_window_start, call_window_end, timezone, dnc_listed, max_retries, retry_delay_minutes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
    [data.tenantId, data.name, data.description || null, data.agentId || null, data.squadId || null,
     data.scheduleType || "immediate", data.scheduledAt || null, data.dailyLimit || 100,
     data.callWindowStart || "09:00", data.callWindowEnd || "21:00", data.timezone || "Asia/Dhaka",
     JSON.stringify(data.dncListed || []), data.maxRetries || 2, data.retryDelayMinutes || 60]
  );
  return mapCampaign(result.rows[0]);
}

export async function listCampaigns(tenantId) {
  if (shouldUseMemoryFallback()) {
    return Array.from(inMemoryCampaigns.values()).filter(c => c.tenant_id === tenantId).map(mapCampaign);
  }
  const result = await query(`SELECT * FROM campaigns WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]);
  return result.rows.map(mapCampaign);
}

export async function getCampaign(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const c = inMemoryCampaigns.get(id);
    return c && c.tenant_id === tenantId ? mapCampaign(c) : null;
  }
  const result = await query(`SELECT * FROM campaigns WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
  return result.rows.length > 0 ? mapCampaign(result.rows[0]) : null;
}

export async function updateCampaign(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const c = inMemoryCampaigns.get(id);
    if (!c || c.tenant_id !== tenantId) return null;
    const fields = ["name", "description", "status", "dailyLimit", "callWindowStart", "callWindowEnd", "timezone", "maxRetries", "retryDelayMinutes"];
    fields.forEach(f => { if (updates[f] !== undefined) c[f] = updates[f]; });
    c.updated_at = new Date().toISOString();
    return mapCampaign(c);
  }

  const allowed = ["name", "description", "status", "agent_id", "squad_id", "daily_limit", "call_window_start", "call_window_end", "timezone", "max_retries", "retry_delay_minutes"];
  const sets = []; const vals = []; let idx = 1;
  for (const [k, v] of Object.entries(updates)) {
    const dbKey = k.replace(/([A-Z])/g, "_$1").toLowerCase();
    if (allowed.includes(dbKey)) { sets.push(`${dbKey} = $${idx++}`); vals.push(v); }
  }
  if (sets.length === 0) return getCampaign(id, tenantId);
  sets.push("updated_at = NOW()");
  const result = await query(`UPDATE campaigns SET ${sets.join(", ")} WHERE id = $${idx} AND tenant_id = $${idx + 1} RETURNING *`, [...vals, id, tenantId]);
  return result.rows.length > 0 ? mapCampaign(result.rows[0]) : null;
}

export async function deleteCampaign(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const c = inMemoryCampaigns.get(id);
    if (!c || c.tenant_id !== tenantId) return false;
    inMemoryCampaigns.delete(id); return true;
  }
  const result = await query(`DELETE FROM campaigns WHERE id = $1 AND tenant_id = $2 RETURNING id`, [id, tenantId]);
  return result.rows.length > 0;
}

export async function addCampaignContacts(campaignId, tenantId, contacts) {
  if (shouldUseMemoryFallback()) {
    const added = contacts.map(c => {
      const id = crypto.randomUUID();
      const entry = { id, campaign_id: campaignId, tenant_id: tenantId, phone: c.phone, name: c.name || null, metadata: c.metadata || {}, status: "pending", attempt_count: 0, created_at: new Date().toISOString() };
      inMemoryContacts.set(id, entry);
      return entry;
    });
    const c = inMemoryCampaigns.get(campaignId);
    if (c) { c.total_contacts = (c.total_contacts || 0) + added.length; }
    return added.map(mapContact);
  }

  const batchSize = 100;
  const all = [];
  for (let i = 0; i < contacts.length; i += batchSize) {
    const batch = contacts.slice(i, i + batchSize);
    const vals = []; const params = [];
    batch.forEach((c, j) => {
      const base = j * 5;
      vals.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`);
      params.push(campaignId, tenantId, c.phone, c.name || null, JSON.stringify(c.metadata || {}));
    });
    const res = await query(
      `INSERT INTO campaign_contacts (campaign_id, tenant_id, phone, name, metadata) VALUES ${vals.join(", ")} RETURNING *`,
      params
    );
    all.push(...res.rows.map(mapContact));
  }

  await query(`UPDATE campaigns SET total_contacts = total_contacts + $1, updated_at = NOW() WHERE id = $2`, [all.length, campaignId]);
  return all;
}

export async function listCampaignContacts(campaignId, tenantId, status = null, limit = 500) {
  if (shouldUseMemoryFallback()) {
    let list = Array.from(inMemoryContacts.values()).filter(c => c.campaign_id === campaignId && c.tenant_id === tenantId);
    if (status) list = list.filter(c => c.status === status);
    return list.slice(0, limit).map(mapContact);
  }
  const where = status ? "AND status = $3" : "";
  const params = status ? [campaignId, tenantId, status] : [campaignId, tenantId];
  const result = await query(`SELECT * FROM campaign_contacts WHERE campaign_id = $1 AND tenant_id = $2 ${where} ORDER BY created_at DESC LIMIT $${params.length + 1}`, [...params, limit]);
  return result.rows.map(mapContact);
}

export async function updateContactStatus(id, updates) {
  if (shouldUseMemoryFallback()) {
    const c = inMemoryContacts.get(id);
    if (!c) return null;
    Object.assign(c, updates);
    return mapContact(c);
  }
  const sets = []; const vals = []; let idx = 1;
  const allowed = ["status", "call_id", "attempted_at", "called_at", "connected_at", "completed_at", "attempt_count", "last_error"];
  for (const [k, v] of Object.entries(updates)) {
    if (allowed.includes(k)) { sets.push(`${k} = $${idx++}`); vals.push(v); }
  }
  if (sets.length === 0) return null;
  const result = await query(`UPDATE campaign_contacts SET ${sets.join(", ")} WHERE id = $${idx} RETURNING *`, [...vals, id]);
  return result.rows.length > 0 ? mapContact(result.rows[0]) : null;
}

export async function getCampaignStats(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const contacts = Array.from(inMemoryContacts.values()).filter(c => c.campaign_id === id && c.tenant_id === tenantId);
    return {
      total: contacts.length, pending: contacts.filter(c => c.status === "pending").length,
      called: contacts.filter(c => c.status === "called").length,
      connected: contacts.filter(c => c.status === "connected").length,
      completed: contacts.filter(c => c.status === "completed").length,
      failed: contacts.filter(c => c.status === "failed").length
    };
  }
  const result = await query(
    `SELECT COUNT(*) as total,
            COUNT(*) FILTER (WHERE status = 'pending') as pending,
            COUNT(*) FILTER (WHERE status = 'called') as called,
            COUNT(*) FILTER (WHERE status = 'connected') as connected,
            COUNT(*) FILTER (WHERE status = 'completed') as completed,
            COUNT(*) FILTER (WHERE status = 'failed') as failed
     FROM campaign_contacts WHERE campaign_id = $1 AND tenant_id = $2`,
    [id, tenantId]
  );
  return result.rows[0];
}
