import { query, shouldUseMemoryFallback } from "../db.js";

const inMemorySchemas = new Map();
const inMemoryResults = new Map();

function mapSchema(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    description: row.description,
    jsonSchema: row.json_schema,
    llmProvider: row.llm_provider,
    llmModel: row.llm_model,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapResult(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    schemaId: row.schema_id,
    callId: row.call_id,
    inputText: row.input_text,
    output: row.output,
    rawLlmResponse: row.raw_llm_response,
    status: row.status,
    error: row.error,
    processingTimeMs: row.processing_time_ms,
    createdAt: row.created_at
  };
}

export async function createSchema(data) {
  if (shouldUseMemoryFallback()) {
    const id = crypto.randomUUID();
    const entry = {
      id, tenant_id: data.tenantId, name: data.name, description: data.description || "",
      json_schema: data.jsonSchema, llm_provider: data.llmProvider || null,
      llm_model: data.llmModel || null, is_default: data.isDefault || false,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    if (!inMemorySchemas.has(data.tenantId)) inMemorySchemas.set(data.tenantId, []);
    inMemorySchemas.get(data.tenantId).push(entry);
    return mapSchema(entry);
  }

  const result = await query(
    `INSERT INTO structured_output_schemas (tenant_id, name, description, json_schema, llm_provider, llm_model, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [data.tenantId, data.name, data.description || "", JSON.stringify(data.jsonSchema),
     data.llmProvider || null, data.llmModel || null, data.isDefault || false]
  );
  return mapSchema(result.rows[0]);
}

export async function listSchemas(tenantId) {
  if (shouldUseMemoryFallback()) {
    return (inMemorySchemas.get(tenantId) || []).map(mapSchema);
  }
  const result = await query(
    `SELECT * FROM structured_output_schemas WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId]
  );
  return result.rows.map(mapSchema);
}

export async function getSchema(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const list = inMemorySchemas.get(tenantId) || [];
    return mapSchema(list.find(s => s.id === id));
  }
  const result = await query(
    `SELECT * FROM structured_output_schemas WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId]
  );
  if (result.rows.length === 0) return null;
  return mapSchema(result.rows[0]);
}

export async function updateSchema(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const list = inMemorySchemas.get(tenantId) || [];
    const idx = list.findIndex(s => s.id === id);
    if (idx === -1) return null;
    Object.assign(list[idx], {
      ...(updates.name && { name: updates.name }),
      ...(updates.description !== undefined && { description: updates.description }),
      ...(updates.jsonSchema && { json_schema: updates.jsonSchema }),
      ...(updates.llmProvider && { llm_provider: updates.llmProvider }),
      ...(updates.llmModel && { llm_model: updates.llmModel }),
      ...(updates.isDefault !== undefined && { is_default: updates.isDefault }),
      updated_at: new Date().toISOString()
    });
    return mapSchema(list[idx]);
  }

  const fields = [];
  const values = [];
  let idx = 1;

  if (updates.name !== undefined) { fields.push(`name = $${idx++}`); values.push(updates.name); }
  if (updates.description !== undefined) { fields.push(`description = $${idx++}`); values.push(updates.description); }
  if (updates.jsonSchema !== undefined) { fields.push(`json_schema = $${idx++}`); values.push(JSON.stringify(updates.jsonSchema)); }
  if (updates.llmProvider !== undefined) { fields.push(`llm_provider = $${idx++}`); values.push(updates.llmProvider); }
  if (updates.llmModel !== undefined) { fields.push(`llm_model = $${idx++}`); values.push(updates.llmModel); }
  if (updates.isDefault !== undefined) { fields.push(`is_default = $${idx++}`); values.push(updates.isDefault); }
  if (fields.length === 0) return getSchema(id, tenantId);

  fields.push(`updated_at = NOW()`);
  const result = await query(
    `UPDATE structured_output_schemas SET ${fields.join(", ")} WHERE id = $${idx} AND tenant_id = $${idx + 1} RETURNING *`,
    [...values, id, tenantId]
  );
  if (result.rows.length === 0) return null;
  return mapSchema(result.rows[0]);
}

export async function deleteSchema(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const list = inMemorySchemas.get(tenantId) || [];
    const idx = list.findIndex(s => s.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    return true;
  }
  const result = await query(
    `DELETE FROM structured_output_schemas WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [id, tenantId]
  );
  return result.rows.length > 0;
}

export async function createResult(data) {
  if (shouldUseMemoryFallback()) {
    const id = crypto.randomUUID();
    const entry = {
      id, tenant_id: data.tenantId, schema_id: data.schemaId, call_id: data.callId || null,
      input_text: data.inputText || null, output: data.output || null,
      raw_llm_response: data.rawLlmResponse || null, status: data.status || "completed",
      error: data.error || null, processing_time_ms: data.processingTimeMs || null,
      created_at: new Date().toISOString()
    };
    if (!inMemoryResults.has(data.tenantId)) inMemoryResults.set(data.tenantId, []);
    inMemoryResults.get(data.tenantId).push(entry);
    return mapResult(entry);
  }

  const result = await query(
    `INSERT INTO structured_output_results (tenant_id, schema_id, call_id, input_text, output, raw_llm_response, status, error, processing_time_ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [data.tenantId, data.schemaId, data.callId || null, data.inputText || null,
     data.output ? JSON.stringify(data.output) : null, data.rawLlmResponse || null,
     data.status || "completed", data.error || null, data.processingTimeMs || null]
  );
  return mapResult(result.rows[0]);
}

export async function listResults(schemaId, tenantId, limit = 50) {
  if (shouldUseMemoryFallback()) {
    const all = inMemoryResults.get(tenantId) || [];
    return all.filter(r => r.schema_id === schemaId).slice(0, limit).map(mapResult);
  }
  const result = await query(
    `SELECT * FROM structured_output_results
     WHERE schema_id = $1 AND tenant_id = $2
     ORDER BY created_at DESC LIMIT $3`,
    [schemaId, tenantId, limit]
  );
  return result.rows.map(mapResult);
}
