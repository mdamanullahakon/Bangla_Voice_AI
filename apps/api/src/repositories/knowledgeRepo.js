import { query, shouldUseMemoryFallback } from "../db.js";

const memoryKBs = new Map();
const memoryFiles = new Map();

export async function createKnowledgeBase({ tenantId, name, description, provider = "local", config = {} }) {
  if (shouldUseMemoryFallback()) {
    const kb = {
      id: "mem-" + Date.now(),
      tenantId,
      name,
      description,
      provider,
      config,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    memoryKBs.set(kb.id, kb);
    return kb;
  }

  const result = await query(
    `insert into knowledge_bases (tenant_id, name, description, provider, config)
     values ($1, $2, $3, $4, $5)
     returning *`,
    [tenantId, name, description || null, provider, JSON.stringify(config)]
  );
  return result.rows[0];
}

export async function getKnowledgeBase(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const kb = memoryKBs.get(id);
    return kb && kb.tenantId === tenantId ? kb : null;
  }

  const result = await query(
    "select * from knowledge_bases where id = $1 and tenant_id = $2",
    [id, tenantId]
  );
  return result.rows[0] || null;
}

export async function listKnowledgeBases(tenantId) {
  if (shouldUseMemoryFallback()) {
    return Array.from(memoryKBs.values()).filter(kb => kb.tenantId === tenantId);
  }

  const result = await query(
    "select * from knowledge_bases where tenant_id = $1 order by created_at desc",
    [tenantId]
  );
  return result.rows;
}

export async function updateKnowledgeBase(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const kb = memoryKBs.get(id);
    if (!kb || kb.tenantId !== tenantId) return null;
    Object.assign(kb, updates, { updatedAt: new Date().toISOString() });
    return kb;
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
    `update knowledge_bases set ${fields.join(", ")} where id = $${idx} and tenant_id = $${idx + 1} returning *`,
    values
  );
  return result.rows[0] || null;
}

export async function deleteKnowledgeBase(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const kb = memoryKBs.get(id);
    if (!kb || kb.tenantId !== tenantId) return false;
    memoryKBs.delete(id);
    return true;
  }

  const result = await query(
    "delete from knowledge_bases where id = $1 and tenant_id = $2 returning id",
    [id, tenantId]
  );
  return result.rowCount > 0;
}

export async function addKnowledgeFile({ knowledgeBaseId, filename, contentType, storageKey }) {
  if (shouldUseMemoryFallback()) {
    const file = {
      id: "mem-" + Date.now(),
      knowledgeBaseId,
      filename,
      contentType,
      storageKey,
      chunkCount: 0,
      status: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    memoryFiles.set(file.id, file);
    return file;
  }

  const result = await query(
    `insert into knowledge_files (knowledge_base_id, filename, content_type, storage_key, status)
     values ($1, $2, $3, $4, 'pending')
     returning *`,
    [knowledgeBaseId, filename, contentType || null, storageKey]
  );
  return result.rows[0];
}

export async function getKnowledgeFiles(knowledgeBaseId) {
  if (shouldUseMemoryFallback()) {
    return Array.from(memoryFiles.values()).filter(f => f.knowledgeBaseId === knowledgeBaseId);
  }

  const result = await query(
    "select * from knowledge_files where knowledge_base_id = $1 order by created_at desc",
    [knowledgeBaseId]
  );
  return result.rows;
}

export async function updateFileStatus(fileId, status, chunkCount = null) {
  if (shouldUseMemoryFallback()) {
    const file = memoryFiles.get(fileId);
    if (file) {
      file.status = status;
      if (chunkCount !== null) file.chunkCount = chunkCount;
      file.updatedAt = new Date().toISOString();
    }
    return file;
  }

  const result = await query(
    "update knowledge_files set status = $1, chunk_count = coalesce($2, chunk_count), updated_at = now() where id = $3 returning *",
    [status, chunkCount, fileId]
  );
  return result.rows[0] || null;
}

export async function assignKnowledgeBaseToAgent(agentId, knowledgeBaseId) {
  if (shouldUseMemoryFallback()) {
    return { id: "mem-" + Date.now(), agentId, knowledgeBaseId };
  }

  const result = await query(
    "insert into agent_knowledge_bases (agent_id, knowledge_base_id) values ($1, $2) on conflict do nothing returning *",
    [agentId, knowledgeBaseId]
  );
  return result.rows[0] || null;
}

export async function removeKnowledgeBaseFromAgent(agentId, knowledgeBaseId) {
  if (shouldUseMemoryFallback()) {
    return true;
  }

  const result = await query(
    "delete from agent_knowledge_bases where agent_id = $1 and knowledge_base_id = $2",
    [agentId, knowledgeBaseId]
  );
  return result.rowCount > 0;
}

export async function getAgentKnowledgeBases(agentId) {
  if (shouldUseMemoryFallback()) {
    return [];
  }

  const result = await query(
    `select kb.* from knowledge_bases kb
     join agent_knowledge_bases akb on kb.id = akb.knowledge_base_id
     where akb.agent_id = $1
     order by kb.created_at`,
    [agentId]
  );
  return result.rows;
}

export async function searchKnowledge(knowledgeBaseId, query_text, limit = 5) {
  if (shouldUseMemoryFallback()) {
    return [];
  }

  const result = await query(
    `select kc.content, kc.metadata, kc.embedding <-> $1 as distance
     from knowledge_chunks kc
     join knowledge_files kf on kc.knowledge_file_id = kf.id
     where kf.knowledge_base_id = $2
     order by distance
     limit $3`,
    [query_text, knowledgeBaseId, limit]
  );
  return result.rows;
}
