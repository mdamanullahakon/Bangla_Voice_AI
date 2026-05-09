import { randomUUID } from "crypto";
import { query, shouldUseMemoryFallback } from "../db.js";

const inMemoryTranscripts = [];

function usingMemoryFallback() {
  return shouldUseMemoryFallback();
}

function mapRow(row) {
  return {
    id: row.id,
    callId: row.call_id,
    speaker: row.speaker,
    content: row.content,
    language: row.language,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    qualityScore: row.quality_score,
    flaggedReason: row.flagged_reason,
    qaReviewedBy: row.qa_reviewed_by,
    qaReviewedAt: row.qa_reviewed_at
  };
}

export async function addTranscriptEvent(payload) {
  if (usingMemoryFallback()) {
    const event = {
      id: randomUUID(),
      callId: payload.callId,
      speaker: payload.speaker || "system",
      content: payload.content || "",
      language: payload.language || "bn-BD",
      startedAt: payload.startedAt || null,
      endedAt: payload.endedAt || null,
      createdAt: new Date().toISOString(),
      qualityScore: null,
      flaggedReason: null
    };
    inMemoryTranscripts.push(event);
    return event;
  }

  try {
    const result = await query(
      `insert into transcripts (call_id, speaker, content, language, started_at, ended_at)
       values ($1, $2, $3, $4, $5, $6)
       returning id, call_id, speaker, content, language, started_at, ended_at, created_at, 
                 quality_score, flagged_reason, qa_reviewed_by, qa_reviewed_at`,
      [
        payload.callId,
        payload.speaker || "system",
        payload.content || "",
        payload.language || "bn-BD",
        payload.startedAt || null,
        payload.endedAt || null
      ]
    );
    return mapRow(result.rows[0]);
  } catch {
    const event = {
      id: randomUUID(),
      callId: payload.callId,
      speaker: payload.speaker || "system",
      content: payload.content || "",
      language: payload.language || "bn-BD",
      startedAt: payload.startedAt || null,
      endedAt: payload.endedAt || null,
      createdAt: new Date().toISOString(),
      qualityScore: null,
      flaggedReason: null
    };
    inMemoryTranscripts.push(event);
    return event;
  }
}

export async function listTranscriptsByCallId(callId, limit = 100, offset = 0, searchTerm = null) {
  if (usingMemoryFallback()) {
    let items = inMemoryTranscripts.filter((item) => item.callId === callId);
    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      items = items.filter(item => 
        item.content.toLowerCase().includes(lowerTerm)
      );
    }
    return items.slice(offset, offset + limit).reverse();
  }

  try {
    let where = "where call_id = $1";
    let params = [callId, limit, offset];
    
    if (searchTerm) {
      where += " and content ilike $4";
      params = [callId, `%${searchTerm}%`, limit, offset];
    }

    const result = await query(
      `select id, call_id, speaker, content, language, started_at, ended_at, created_at,
              quality_score, flagged_reason, qa_reviewed_by, qa_reviewed_at
       from transcripts
       ${where}
       order by created_at desc
       limit $2 offset $3`,
      searchTerm ? [callId, `%${searchTerm}%`, limit, offset] : [callId, limit, offset]
    );
    return result.rows.map(mapRow);
  } catch {
    let items = inMemoryTranscripts.filter((item) => item.callId === callId);
    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      items = items.filter(item => item.content.toLowerCase().includes(lowerTerm));
    }
    return items.slice(offset, offset + limit).reverse();
  }
}

export async function updateTranscriptQA(transcriptId, qaPayload) {
  const updateFields = [];
  const values = [];
  let paramIndex = 1;

  if (qaPayload.qualityScore !== undefined) {
    updateFields.push(`quality_score = $${paramIndex++}`);
    values.push(qaPayload.qualityScore);
  }
  if (qaPayload.flaggedReason !== undefined) {
    updateFields.push(`flagged_reason = $${paramIndex++}`);
    values.push(qaPayload.flaggedReason);
  }
  if (qaPayload.qaReviewedBy !== undefined) {
    updateFields.push(`qa_reviewed_by = $${paramIndex++}`);
    values.push(qaPayload.qaReviewedBy);
  }

  updateFields.push(`qa_reviewed_at = now()`);
  values.push(transcriptId);

  if (updateFields.length === 1) {
    return null;
  }

  if (usingMemoryFallback()) {
    const index = inMemoryTranscripts.findIndex(t => t.id === transcriptId);
    if (index === -1) return null;

    if (qaPayload.qualityScore !== undefined) inMemoryTranscripts[index].qualityScore = qaPayload.qualityScore;
    if (qaPayload.flaggedReason !== undefined) inMemoryTranscripts[index].flaggedReason = qaPayload.flaggedReason;
    if (qaPayload.qaReviewedBy !== undefined) inMemoryTranscripts[index].qaReviewedBy = qaPayload.qaReviewedBy;
    inMemoryTranscripts[index].qaReviewedAt = new Date().toISOString();
    
    return inMemoryTranscripts[index];
  }

  try {
    const result = await query(
      `update transcripts
       set ${updateFields.join(", ")}
       where id = $${paramIndex}
       returning id, call_id, speaker, content, language, started_at, ended_at, created_at,
                 quality_score, flagged_reason, qa_reviewed_by, qa_reviewed_at`,
      values
    );
    if (result.rowCount === 0) return null;
    return mapRow(result.rows[0]);
  } catch {
    return null;
  }
}

export async function getTranscriptById(transcriptId, tenantId = null) {
  if (usingMemoryFallback()) {
    const t = inMemoryTranscripts.find(t => t.id === transcriptId);
    return t && (!tenantId || t.tenantId === tenantId) ? t : null;
  }

  try {
    const where = tenantId
      ? `where t.id = $1 AND c.tenant_id = $2`
      : `where t.id = $1`;
    const params = tenantId ? [transcriptId, tenantId] : [transcriptId];
    const result = await query(
      `select t.id, t.call_id, t.speaker, t.content, t.language, t.started_at, t.ended_at, t.created_at,
              t.quality_score, t.flagged_reason, t.qa_reviewed_by, t.qa_reviewed_at
       from transcripts t
       join calls c ON t.call_id = c.id
       ${where}`,
      params
    );
    if (result.rowCount === 0) return null;
    return mapRow(result.rows[0]);
  } catch {
    const t = inMemoryTranscripts.find(t => t.id === transcriptId);
    return t && (!tenantId || t.tenantId === tenantId) ? t : null;
  }
}

export async function getTranscriptByCallId(callId) {
  if (usingMemoryFallback()) {
    return inMemoryTranscripts.filter(t => t.callId === callId);
  }

  try {
    const result = await query(
      `select id, call_id, speaker, content, language, started_at, ended_at, created_at,
              quality_score, flagged_reason, qa_reviewed_by, qa_reviewed_at
       from transcripts
       where call_id = $1
       order by created_at asc`,
      [callId]
    );
    return result.rows.map(mapRow);
  } catch {
    return inMemoryTranscripts.filter(t => t.callId === callId);
  }
}

export async function listAllTranscripts(tenantId, limit = 50, offset = 0) {
  if (usingMemoryFallback()) {
    return inMemoryTranscripts.slice(offset, offset + limit);
  }

  try {
    const result = await query(
      `select t.id, t.call_id, t.speaker, t.content, t.language, t.started_at, t.ended_at, t.created_at,
              t.quality_score, t.flagged_reason, t.qa_reviewed_by, t.qa_reviewed_at,
              c.tenant_id
       from transcripts t
       join calls c on c.id = t.call_id
       where c.tenant_id = $1
       order by t.created_at desc
       limit $2 offset $3`,
      [tenantId, limit, offset]
    );
    return result.rows.map(mapRow);
  } catch {
    return inMemoryTranscripts.slice(offset, offset + limit);
  }
}
