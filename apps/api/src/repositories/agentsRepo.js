import { randomUUID } from "crypto";
import { query, shouldUseMemoryFallback } from "../db.js";

const inMemoryAgents = new Map();

function mapRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    version: row.version,
    isDefault: row.is_default,
    sttProvider: row.stt_provider,
    sttModel: row.stt_model,
    sttLanguage: row.stt_language,
    llmProvider: row.llm_provider,
    llmModel: row.llm_model,
    llmTemperature: row.llm_temperature,
    llmMaxTokens: row.llm_max_tokens,
    ttsProvider: row.tts_provider,
    ttsModel: row.tts_model,
    voiceProvider: row.voice_provider || row.tts_provider,
    voiceId: row.voice_id,
    model: row.model || row.llm_model,
    systemPrompt: row.system_prompt,
    firstMessage: row.first_message,
    language: row.language,
    backgroundDenoiseEnabled: row.background_denoise_enabled,
    backgroundSoundUrl: row.background_sound_url,
    silenceTimeoutMs: row.silence_timeout_ms,
    interruptionEnabled: row.interruption_enabled,
    interruptionThresholdMs: row.interruption_threshold_ms,
    recordingEnabled: row.recording_enabled,
    recordingFormat: row.recording_format,
    loggingEnabled: row.logging_enabled,
    transcriptEnabled: row.transcript_enabled,
    metadata: row.metadata,
    tools: row.tools || [],
    knowledgeBases: row.knowledge_bases || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toMemoryAgent(payload) {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    tenantId: payload.tenantId || "default-tenant-0000",
    name: payload.name,
    version: 1,
    isDefault: false,
    sttProvider: payload.sttProvider || "deepgram",
    sttModel: payload.sttModel || null,
    sttLanguage: payload.sttLanguage || payload.language || "bn-BD",
    llmProvider: payload.llmProvider || "openai",
    llmModel: payload.llmModel || payload.model || "gpt-4o-mini",
    llmTemperature: payload.llmTemperature ?? 0.7,
    llmMaxTokens: payload.llmMaxTokens ?? 500,
    ttsProvider: payload.ttsProvider || "elevenlabs",
    ttsModel: payload.ttsModel || null,
    voiceProvider: payload.voiceProvider || payload.ttsProvider || "elevenlabs",
    voiceId: payload.voiceId || null,
    model: payload.model || payload.llmModel || "gpt-4o-mini",
    systemPrompt: payload.systemPrompt || "",
    firstMessage: payload.firstMessage || null,
    language: payload.language || "bn-BD",
    backgroundDenoiseEnabled: false,
    backgroundSoundUrl: null,
    silenceTimeoutMs: 2000,
    interruptionEnabled: true,
    interruptionThresholdMs: 300,
    recordingEnabled: true,
    recordingFormat: "wav",
    loggingEnabled: true,
    transcriptEnabled: true,
    metadata: {},
    tools: [],
    knowledgeBases: [],
    createdAt: now,
    updatedAt: now
  };
}

function usingMemoryFallback() {
  return shouldUseMemoryFallback();
}

export async function listAgents(tenantId) {
  if (usingMemoryFallback()) {
    return Array.from(inMemoryAgents.values()).filter(a => a.tenantId === tenantId);
  }

  try {
    const result = await query(
      `select id, tenant_id, name, version, is_default, stt_provider, stt_model, stt_language,
              llm_provider, llm_model, llm_temperature, llm_max_tokens, tts_provider, tts_model,
              voice_provider, voice_id, model, system_prompt, first_message, language,
              background_denoise_enabled, background_sound_url, silence_timeout_ms,
              interruption_enabled, interruption_threshold_ms, recording_enabled, recording_format,
              logging_enabled, transcript_enabled, metadata, tools, knowledge_bases,
              created_at, updated_at
       from agents where tenant_id = $1 order by created_at desc`,
      [tenantId]
    );
    return result.rows.map(mapRow);
  } catch {
    return Array.from(inMemoryAgents.values()).filter(a => a.tenantId === tenantId);
  }
}

export async function getAgentById(id, tenantId) {
  if (usingMemoryFallback()) {
    const agent = inMemoryAgents.get(id);
    return agent && agent.tenantId === tenantId ? agent : null;
  }

  try {
    const result = await query(
      `select id, tenant_id, name, version, is_default, stt_provider, stt_model, stt_language,
              llm_provider, llm_model, llm_temperature, llm_max_tokens, tts_provider, tts_model,
              voice_provider, voice_id, model, system_prompt, first_message, language,
              background_denoise_enabled, background_sound_url, silence_timeout_ms,
              interruption_enabled, interruption_threshold_ms, recording_enabled, recording_format,
              logging_enabled, transcript_enabled, metadata, tools, knowledge_bases,
              created_at, updated_at
       from agents where id = $1 and tenant_id = $2`,
      [id, tenantId]
    );
    if (result.rowCount === 0) return null;
    return mapRow(result.rows[0]);
  } catch {
    const agent = inMemoryAgents.get(id);
    return agent && agent.tenantId === tenantId ? agent : null;
  }
}

export async function createAgent(payload) {
  if (usingMemoryFallback()) {
    const newAgent = toMemoryAgent(payload);
    inMemoryAgents.set(newAgent.id, newAgent);
    return newAgent;
  }

  try {
    const result = await query(
      `insert into agents (tenant_id, name, language, system_prompt, voice_provider, voice_id, model,
                           stt_provider, stt_model, stt_language, llm_provider, llm_model, llm_temperature, llm_max_tokens,
                           tts_provider, tts_model, first_message, silence_timeout_ms, interruption_enabled,
                           interruption_threshold_ms, recording_enabled, recording_format, logging_enabled, transcript_enabled,
                           metadata, tools, knowledge_bases)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
       returning id, tenant_id, name, version, is_default, stt_provider, stt_model, stt_language,
                 llm_provider, llm_model, llm_temperature, llm_max_tokens, tts_provider, tts_model,
                 voice_provider, voice_id, model, system_prompt, first_message, language,
                 background_denoise_enabled, background_sound_url, silence_timeout_ms,
                 interruption_enabled, interruption_threshold_ms, recording_enabled, recording_format,
                 logging_enabled, transcript_enabled, metadata, tools, knowledge_bases,
                 created_at, updated_at`,
      [
        payload.tenantId,
        payload.name,
        payload.language || "bn-BD",
        payload.systemPrompt || "",
        payload.voiceProvider || payload.ttsProvider || "unconfigured",
        payload.voiceId || "unconfigured",
        payload.model || payload.llmModel || "gpt-4o-mini",
        payload.sttProvider || "deepgram",
        payload.sttModel || null,
        payload.sttLanguage || payload.language || "bn-BD",
        payload.llmProvider || "openai",
        payload.llmModel || payload.model || "gpt-4o-mini",
        payload.llmTemperature ?? 0.7,
        payload.llmMaxTokens ?? 500,
        payload.ttsProvider || "elevenlabs",
        payload.ttsModel || null,
        payload.firstMessage || null,
        payload.silenceTimeoutMs ?? 2000,
        payload.interruptionEnabled !== undefined ? payload.interruptionEnabled : true,
        payload.interruptionThresholdMs ?? 300,
        payload.recordingEnabled !== undefined ? payload.recordingEnabled : true,
        payload.recordingFormat || "wav",
        payload.loggingEnabled !== undefined ? payload.loggingEnabled : true,
        payload.transcriptEnabled !== undefined ? payload.transcriptEnabled : true,
        payload.metadata ? JSON.stringify(payload.metadata) : "{}",
        payload.tools ? JSON.stringify(payload.tools) : "[]",
        payload.knowledgeBases ? JSON.stringify(payload.knowledgeBases) : "[]"
      ]
    );
    return mapRow(result.rows[0]);
  } catch {
    const newAgent = toMemoryAgent(payload);
    inMemoryAgents.set(newAgent.id, newAgent);
    return newAgent;
  }
}

export async function updateAgent(id, tenantId, payload) {
  if (usingMemoryFallback()) {
    const existing = inMemoryAgents.get(id);
    if (!existing || existing.tenantId !== tenantId) return null;
    const updated = { ...existing, ...payload, updatedAt: new Date().toISOString() };
    inMemoryAgents.set(id, updated);
    return updated;
  }

  const existing = await getAgentById(id, tenantId);
  if (!existing) return null;

  const fields = [];
  const values = [];
  let idx = 3;

  const stringFields = {
    name: payload.name,
    language: payload.language,
    systemPrompt: payload.systemPrompt,
    firstMessage: payload.firstMessage,
    voiceProvider: payload.voiceProvider || payload.ttsProvider,
    voiceId: payload.voiceId,
    model: payload.model || payload.llmModel,
    sttProvider: payload.sttProvider,
    sttModel: payload.sttModel,
    sttLanguage: payload.sttLanguage,
    llmProvider: payload.llmProvider,
    llmModel: payload.llmModel,
    ttsProvider: payload.ttsProvider,
    ttsModel: payload.ttsModel,
    recordingFormat: payload.recordingFormat
  };

  const numericFields = {
    llmTemperature: payload.llmTemperature,
    llmMaxTokens: payload.llmMaxTokens,
    silenceTimeoutMs: payload.silenceTimeoutMs,
    interruptionThresholdMs: payload.interruptionThresholdMs
  };

  const booleanFields = {
    backgroundDenoiseEnabled: payload.backgroundDenoiseEnabled,
    interruptionEnabled: payload.interruptionEnabled,
    recordingEnabled: payload.recordingEnabled,
    loggingEnabled: payload.loggingEnabled,
    transcriptEnabled: payload.transcriptEnabled
  };

  const jsonFields = {
    metadata: payload.metadata,
    tools: payload.tools,
    knowledgeBases: payload.knowledgeBases
  };

  for (const [key, value] of Object.entries(stringFields)) {
    if (value !== undefined) {
      fields.push(`${toSnakeCase(key)} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  for (const [key, value] of Object.entries(numericFields)) {
    if (value !== undefined) {
      fields.push(`${toSnakeCase(key)} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  for (const [key, value] of Object.entries(booleanFields)) {
    if (value !== undefined) {
      fields.push(`${toSnakeCase(key)} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  for (const [key, value] of Object.entries(jsonFields)) {
    if (value !== undefined) {
      fields.push(`${toSnakeCase(key)} = $${idx}`);
      values.push(JSON.stringify(value));
      idx++;
    }
  }

  if (fields.length === 0) return existing;

  fields.push("updated_at = now()");
  values.push(id, tenantId);
  const whereIdx = idx;

  try {
    const result = await query(
      `update agents set ${fields.join(", ")} where id = $${whereIdx} and tenant_id = $${whereIdx + 1}
       returning id, tenant_id, name, version, is_default, stt_provider, stt_model, stt_language,
                 llm_provider, llm_model, llm_temperature, llm_max_tokens, tts_provider, tts_model,
                 voice_provider, voice_id, model, system_prompt, first_message, language,
                 background_denoise_enabled, background_sound_url, silence_timeout_ms,
                 interruption_enabled, interruption_threshold_ms, recording_enabled, recording_format,
                 logging_enabled, transcript_enabled, metadata, tools, knowledge_bases,
                 created_at, updated_at`,
      values
    );
    return mapRow(result.rows[0]);
  } catch {
    const memoryExisting = inMemoryAgents.get(id);
    if (!memoryExisting || memoryExisting.tenantId !== tenantId) return null;
    const updated = { ...memoryExisting, ...payload, updatedAt: new Date().toISOString() };
    inMemoryAgents.set(id, updated);
    return updated;
  }
}

function toSnakeCase(str) {
  return str.replace(/([A-Z])/g, "_$1").toLowerCase();
}

export async function deleteAgent(id, tenantId) {
  if (usingMemoryFallback()) {
    const existing = inMemoryAgents.get(id);
    if (!existing || existing.tenantId !== tenantId) return false;
    return inMemoryAgents.delete(id);
  }

  try {
    const result = await query("delete from agents where id = $1 and tenant_id = $2", [id, tenantId]);
    return result.rowCount > 0;
  } catch {
    const existing = inMemoryAgents.get(id);
    if (!existing || existing.tenantId !== tenantId) return false;
    return inMemoryAgents.delete(id);
  }
}
