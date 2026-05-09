import { randomUUID } from "crypto";
import { query, shouldUseMemoryFallback } from "../db.js";
import { recordUsage } from "./billingRepo.js";

const inMemoryCalls = new Map();
const inMemoryAuditLogs = [];

const VALID_TRANSITIONS = {
  queued: ["ringing", "failed"],
  ringing: ["in-progress", "completed", "failed", "busy", "no-answer", "canceled"],
  "in-progress": ["completed", "failed"],
  completed: [],
  failed: [],
  busy: [],
  "no-answer": [],
  canceled: []
};

function usingMemoryFallback() {
  return shouldUseMemoryFallback();
}

function mapRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    agentId: row.agent_id,
    direction: row.direction,
    fromNumber: row.from_number,
    toNumber: row.to_number,
    providerCallId: row.provider_call_id,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function logCallAudit(callId, tenantId, eventType, fromStatus, toStatus, metadata = {}) {
  const log = {
    id: randomUUID(),
    callId,
    tenantId,
    eventType,
    fromStatus,
    toStatus,
    metadata,
    createdAt: new Date().toISOString()
  };

  if (usingMemoryFallback()) {
    inMemoryAuditLogs.push(log);
    return log;
  }

  try {
    await query(
      `insert into call_audit_logs (call_id, tenant_id, event_type, from_status, to_status, metadata)
       values ($1, $2, $3, $4, $5, $6)`,
      [callId, tenantId, eventType, fromStatus, toStatus, JSON.stringify(metadata)]
    );
  } catch {}
  return log;
}

function isValidTransition(from, to) {
  if (!VALID_TRANSITIONS[from]) return false;
  return VALID_TRANSITIONS[from].includes(to);
}

export async function createCallSession(payload) {
  const now = new Date().toISOString();
  if (usingMemoryFallback()) {
    const call = {
      id: randomUUID(),
      tenantId: payload.tenantId || "default-tenant-0000",
      agentId: payload.agentId || null,
      direction: payload.direction || "inbound",
      fromNumber: payload.fromNumber || "unknown",
      toNumber: payload.toNumber || "unknown",
      providerCallId: payload.providerCallId || null,
      status: payload.status || "queued",
      startedAt: payload.startedAt || null,
      endedAt: null,
      createdAt: now,
      updatedAt: now
    };
    inMemoryCalls.set(call.id, call);
    await logCallAudit(call.id, call.tenantId, "call.created", null, call.status, payload.metadata);
    return call;
  }

  try {
    const result = await query(
      `insert into calls (tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at`,
      [
        payload.tenantId,
        payload.agentId || null,
        payload.direction || "inbound",
        payload.fromNumber || "unknown",
        payload.toNumber || "unknown",
        payload.providerCallId || null,
        payload.status || "queued",
        payload.startedAt || null
      ]
    );
    const created = mapRow(result.rows[0]);
    await logCallAudit(created.id, created.tenantId, "call.created", null, created.status, payload.metadata);
    return created;
  } catch {
    const call = {
      id: randomUUID(),
      tenantId: payload.tenantId || "default-tenant-0000",
      agentId: payload.agentId || null,
      direction: payload.direction || "inbound",
      fromNumber: payload.fromNumber || "unknown",
      toNumber: payload.toNumber || "unknown",
      providerCallId: payload.providerCallId || null,
      status: payload.status || "queued",
      startedAt: payload.startedAt || null,
      endedAt: null,
      createdAt: now,
      updatedAt: now
    };
    inMemoryCalls.set(call.id, call);
    await logCallAudit(call.id, call.tenantId, "call.created", null, call.status, payload.metadata);
    return call;
  }
}

export async function getCallByProviderCallId(providerCallId, tenantId = null) {
  if (usingMemoryFallback()) {
    for (const call of inMemoryCalls.values()) {
      if (call.providerCallId === providerCallId && (!tenantId || call.tenantId === tenantId)) return call;
    }
    return null;
  }

  try {
    const where = tenantId
      ? "where provider_call_id = $1 and tenant_id = $2"
      : "where provider_call_id = $1";
    const params = tenantId ? [providerCallId, tenantId] : [providerCallId];
    
    const result = await query(
      `select id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at
       from calls
       ${where}
       order by created_at desc
       limit 1`,
      params
    );
    if (result.rowCount === 0) return null;
    return mapRow(result.rows[0]);
  } catch {
    for (const call of inMemoryCalls.values()) {
      if (call.providerCallId === providerCallId && (!tenantId || call.tenantId === tenantId)) return call;
    }
    return null;
  }
}

export async function updateCallStatus(callId, status, endedAt = null, tenantId = null) {
  if (usingMemoryFallback()) {
    const existing = inMemoryCalls.get(callId);
    if (!existing || (tenantId && existing.tenantId !== tenantId)) return null;
    
    if (!isValidTransition(existing.status, status)) {
      console.warn(`Invalid transition: ${existing.status} -> ${status}`);
      return existing;
    }

    const updated = { ...existing, status, endedAt: endedAt || existing.endedAt, updatedAt: new Date().toISOString() };
    inMemoryCalls.set(callId, updated);
    await logCallAudit(callId, existing.tenantId, "call.status_updated", existing.status, status, { endedAt });
    return updated;
  }

  try {
    const current = await getCallById(callId, tenantId);
    if (!current) return null;

    if (!isValidTransition(current.status, status)) {
      console.warn(`Invalid transition: ${current.status} -> ${status}`);
      return current;
    }
    
    const endedStatuses = new Set(["completed", "busy", "failed", "no-answer", "canceled"]);
    const result = await query(
      `update calls
       set status = $2,
           ended_at = coalesce($3, ended_at),
           updated_at = now()
       where id = $1 and ($4 is null or tenant_id = $4)
       returning id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at`,
      [callId, status, endedAt, tenantId]
    );
    if (result.rowCount === 0) return null;
    const updated = mapRow(result.rows[0]);
    await logCallAudit(callId, updated.tenantId, "call.status_updated", current.status, status, { endedAt });
    
    if (endedStatuses.has(status) && current.startedAt) {
      const start = new Date(current.startedAt);
      const end = endedAt ? new Date(endedAt) : new Date();
      const durationMinutes = (end - start) / 60000;
      if (durationMinutes > 0) {
        await recordUsage(updated.tenantId, callId, "telephony_minutes", durationMinutes, durationMinutes * 0.05);
      }
    }
    return updated;
  } catch {
    const existing = inMemoryCalls.get(callId);
    if (!existing) return null;
    if (!isValidTransition(existing.status, status)) return existing;
    const updated = { ...existing, status, endedAt: endedAt || existing.endedAt, updatedAt: new Date().toISOString() };
    inMemoryCalls.set(callId, updated);
    await logCallAudit(callId, existing.tenantId, "call.status_updated", existing.status, status, { endedAt });
    
    // Day-22: Record usage in memory mode
    const endedStatusesMem = new Set(["completed", "busy", "failed", "no-answer", "canceled"]);
    if (endedStatusesMem.has(status) && existing.startedAt) {
      const start = new Date(existing.startedAt);
      const end = endedAt ? new Date(endedAt) : new Date();
      const durationMinutes = (end - start) / 60000;
      if (durationMinutes > 0) {
        await recordUsage(existing.tenantId, callId, "telephony_minutes", durationMinutes, durationMinutes * 0.05);
      }
    }
    return updated;
  }
}

export async function attachProviderCallId(callId, providerCallId, status = null, tenantId = null) {
  if (usingMemoryFallback()) {
    const existing = inMemoryCalls.get(callId);
    if (!existing || (tenantId && existing.tenantId !== tenantId)) return null;
    const updated = {
      ...existing,
      providerCallId: providerCallId || existing.providerCallId,
      status: status || existing.status,
      updatedAt: new Date().toISOString()
    };
    inMemoryCalls.set(callId, updated);
    await logCallAudit(callId, existing.tenantId, "call.provider_linked", existing.status, updated.status, { providerCallId });
    return updated;
  }

  try {
    const result = await query(
      `update calls
       set provider_call_id = coalesce($2, provider_call_id),
           status = coalesce($3, status),
           updated_at = now()
       where id = $1 and ($4 is null or tenant_id = $4)
       returning id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at`,
      [callId, providerCallId, status, tenantId]
    );
    if (result.rowCount === 0) return null;
    const updated = mapRow(result.rows[0]);
    await logCallAudit(callId, updated.tenantId, "call.provider_linked", null, updated.status, { providerCallId });
    return updated;
  } catch {
    const existing = inMemoryCalls.get(callId);
    if (!existing) return null;
    const updated = { ...existing, providerCallId: providerCallId || existing.providerCallId, status: status || existing.status, updatedAt: new Date().toISOString() };
    inMemoryCalls.set(callId, updated);
    await logCallAudit(callId, existing.tenantId, "call.provider_linked", existing.status, updated.status, { providerCallId });
    return updated;
  }
}

export async function listCalls(tenantId, limit = 50) {
  if (usingMemoryFallback()) {
    return Array.from(inMemoryCalls.values()).filter(c => c.tenantId === tenantId).slice(0, limit);
  }

  try {
    const result = await query(
      `select id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at
       from calls
       where tenant_id = $1
       order by created_at desc
       limit $2`,
      [tenantId, limit]
    );
    return result.rows.map(mapRow);
  } catch {
    return Array.from(inMemoryCalls.values()).filter(c => c.tenantId === tenantId).slice(0, limit);
  }
}

export async function getCallById(callId, tenantId = null) {
  if (usingMemoryFallback()) {
    const call = inMemoryCalls.get(callId);
    return call && (!tenantId || call.tenantId === tenantId) ? call : null;
  }

  try {
    const where = tenantId ? "where id = $1 and tenant_id = $2" : "where id = $1";
    const params = tenantId ? [callId, tenantId] : [callId];
    const result = await query(
      `select id, tenant_id, agent_id, direction, from_number, to_number, provider_call_id, status, started_at, ended_at, created_at, updated_at
       from calls ${where}`,
      params
    );
    if (result.rowCount === 0) return null;
    return mapRow(result.rows[0]);
  } catch {
    const call = inMemoryCalls.get(callId);
    return call && (!tenantId || call.tenantId === tenantId) ? call : null;
  }
}

export async function listCallAuditLogs(callId, tenantId, limit = 50) {
  if (usingMemoryFallback()) {
    return inMemoryAuditLogs.filter(l => l.callId === callId && l.tenantId === tenantId).slice(-limit);
  }

  try {
    const result = await query(
      `select id, call_id, tenant_id, event_type, from_status, to_status, metadata, created_at
       from call_audit_logs
       where call_id = $1 and tenant_id = $2
       order by created_at desc
       limit $3`,
      [callId, tenantId, limit]
    );
    return result.rows;
  } catch {
    return inMemoryAuditLogs.filter(l => l.callId === callId && l.tenantId === tenantId).slice(-limit);
  }
}
