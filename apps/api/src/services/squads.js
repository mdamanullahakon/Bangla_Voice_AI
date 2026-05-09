import { query } from "../db.js";

export async function createSquad(tenantId, data) {
  const result = await query(
    `INSERT INTO squads (tenant_id, name, description, routing_strategy, fallback_agent_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [tenantId, data.name, data.description || "", data.routingStrategy || "round_robin", data.fallbackAgentId]
  );

  const squad = result.rows[0];

  if (data.members && data.members.length > 0) {
    for (const member of data.members) {
      await query(
        `INSERT INTO squad_members (squad_id, agent_id, priority, condition_expression)
         VALUES ($1, $2, $3, $4)`,
        [squad.id, member.agentId, member.priority || 0, member.condition || null]
      );
    }
  }

  return squad;
}

export async function getSquad(tenantId, squadId) {
  const result = await query(
    `SELECT s.*, a.name as fallback_agent_name
     FROM squads s
     LEFT JOIN agents a ON s.fallback_agent_id = a.id
     WHERE s.id = $1 AND s.tenant_id = $2`,
    [squadId, tenantId]
  );

  const squad = result.rows[0];
  if (!squad) return null;

  const membersResult = await query(
    `SELECT sm.*, a.name as agent_name
     FROM squad_members sm
     JOIN agents a ON sm.agent_id = a.id
     WHERE sm.squad_id = $1
     ORDER BY sm.priority DESC`,
    [squadId]
  );

  squad.members = membersResult.rows;
  return squad;
}

export async function getSquads(tenantId) {
  const result = await query(
    `SELECT s.*, COUNT(sm.id) as member_count
     FROM squads s
     LEFT JOIN squad_members sm ON s.id = sm.squad_id
     WHERE s.tenant_id = $1
     GROUP BY s.id
     ORDER BY s.created_at DESC`,
    [tenantId]
  );

  return result.rows;
}

export async function updateSquad(tenantId, squadId, data) {
  const fields = [];
  const values = [];
  let idx = 3;

  if (data.name !== undefined) { fields.push(`name = $${idx++}`); values.push(data.name); }
  if (data.description !== undefined) { fields.push(`description = $${idx++}`); values.push(data.description); }
  if (data.routingStrategy !== undefined) { fields.push(`routing_strategy = $${idx++}`); values.push(data.routingStrategy); }
  if (data.fallbackAgentId !== undefined) { fields.push(`fallback_agent_id = $${idx++}`); values.push(data.fallbackAgentId); }

  if (fields.length === 0) {
    throw new Error("No fields to update");
  }

  values.push(squadId, tenantId);

  const result = await query(
    `UPDATE squads SET ${fields.join(", ")}, updated_at = NOW()
     WHERE id = $${idx} AND tenant_id = $${idx + 1}
     RETURNING *`,
    values
  );

  return result.rows[0];
}

export async function deleteSquad(tenantId, squadId) {
  await query("DELETE FROM squad_members WHERE squad_id = $1", [squadId]);
  await query("DELETE FROM squads WHERE id = $1 AND tenant_id = $2", [squadId, tenantId]);
}

export async function addSquadMember(squadId, agentId, priority = 0, condition = null) {
  await query(
    `INSERT INTO squad_members (squad_id, agent_id, priority, condition_expression)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (squad_id, agent_id) DO UPDATE SET priority = $3, condition_expression = $4`,
    [squadId, agentId, priority, condition]
  );
}

export async function removeSquadMember(squadId, agentId) {
  await query("DELETE FROM squad_members WHERE squad_id = $1 AND agent_id = $2", [squadId, agentId]);
}

export async function getNextAgentInSquad(squadId, context = {}) {
  const squadResult = await query("SELECT * FROM squads WHERE id = $1", [squadId]);
  const squad = squadResult.rows[0];

  if (!squad) return null;

  const membersResult = await query(
    `SELECT sm.*, a.* FROM squad_members sm
     JOIN agents a ON sm.agent_id = a.id
     WHERE sm.squad_id = $1
     ORDER BY sm.priority DESC`,
    [squadId]
  );

  const members = membersResult.rows;

  if (members.length === 0) return null;

  if (squad.routing_strategy === "priority") {
    const conditionMatch = members.find(m => {
      if (!m.condition_expression) return false;
      try {
        return evalCondition(m.condition_expression, context);
      } catch {
        return false;
      }
    });
    return conditionMatch || members[0];
  }

  const roundRobinIndex = context.callCount ? context.callCount % members.length : 0;
  return members[roundRobinIndex];
}

function evalCondition(expression, context) {
  const safeContext = {};
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      safeContext[key] = value;
    }
  }
  const allowedPattern = /^[a-zA-Z0-9_.\s<>=!&|()"+'\-]*$/;
  if (!allowedPattern.test(expression)) {
    throw new Error("Invalid condition expression");
  }
  const fn = new Function("context", `"use strict"; return (${expression})`);
  return fn(safeContext);
}
