import { query, shouldUseMemoryFallback } from "../db.js";

const memoryTools = new Map();

export async function createTool({ tenantId, name, type, description, config, isDefault = false }) {
  if (shouldUseMemoryFallback()) {
    const tool = {
      id: "mem-" + Date.now(),
      tenantId,
      name,
      type,
      description,
      config: config || {},
      isDefault,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    memoryTools.set(tool.id, tool);
    return tool;
  }

  const result = await query(
    `insert into tools (tenant_id, name, type, description, config, is_default)
     values ($1, $2, $3, $4, $5, $6)
     returning *`,
    [tenantId, name, type, description || null, JSON.stringify(config || {}), isDefault]
  );
  return result.rows[0];
}

export async function getTool(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const tool = memoryTools.get(id);
    return tool && tool.tenantId === tenantId ? tool : null;
  }

  const result = await query(
    "select * from tools where id = $1 and tenant_id = $2",
    [id, tenantId]
  );
  return result.rows[0] || null;
}

export async function listTools(tenantId, type = null) {
  if (shouldUseMemoryFallback()) {
    let tools = Array.from(memoryTools.values()).filter(t => t.tenantId === tenantId);
    if (type) tools = tools.filter(t => t.type === type);
    return tools;
  }

  let sql = "select * from tools where tenant_id = $1";
  const params = [tenantId];

  if (type) {
    sql += " and type = $2";
    params.push(type);
  }

  sql += " order by created_at desc";
  const result = await query(sql, params);
  return result.rows;
}

export async function updateTool(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const tool = memoryTools.get(id);
    if (!tool || tool.tenantId !== tenantId) return null;
    Object.assign(tool, updates, { updatedAt: new Date().toISOString() });
    return tool;
  }

  const fields = [];
  const values = [];
  let idx = 3;

  for (const [key, value] of Object.entries(updates)) {
    fields.push(`${key} = $${idx}`);
    if (key === "config") {
      values.push(JSON.stringify(value));
    } else {
      values.push(value);
    }
    idx++;
  }

  fields.push("updated_at = now()");
  values.push(id, tenantId);

  const result = await query(
    `update tools set ${fields.join(", ")} where id = $${idx} and tenant_id = $${idx + 1} returning *`,
    values
  );
  return result.rows[0] || null;
}

export async function deleteTool(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const tool = memoryTools.get(id);
    if (!tool || tool.tenantId !== tenantId) return false;
    memoryTools.delete(id);
    return true;
  }

  const result = await query(
    "delete from tools where id = $1 and tenant_id = $2 returning id",
    [id, tenantId]
  );
  return result.rowCount > 0;
}

export async function assignToolToAgent(agentId, toolId) {
  if (shouldUseMemoryFallback()) {
    return { id: "mem-" + Date.now(), agentId, toolId };
  }

  const result = await query(
    "insert into agent_tools (agent_id, tool_id) values ($1, $2) on conflict do nothing returning *",
    [agentId, toolId]
  );
  return result.rows[0] || null;
}

export async function removeToolFromAgent(agentId, toolId) {
  if (shouldUseMemoryFallback()) {
    return true;
  }

  const result = await query(
    "delete from agent_tools where agent_id = $1 and tool_id = $2",
    [agentId, toolId]
  );
  return result.rowCount > 0;
}

export async function getAgentTools(agentId) {
  if (shouldUseMemoryFallback()) {
    return [];
  }

  const result = await query(
    `select t.* from tools t
     join agent_tools at on t.id = at.tool_id
     where at.agent_id = $1
     order by t.created_at`,
    [agentId]
  );
  return result.rows;
}
