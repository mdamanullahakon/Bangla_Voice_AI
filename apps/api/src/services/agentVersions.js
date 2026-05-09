import { query } from "../db.js";

export async function createAgentVersion(agentId, config, createdBy) {
  const maxVersionResult = await query(
    "SELECT COALESCE(MAX(version), 0) as max_version FROM agent_versions WHERE agent_id = $1",
    [agentId]
  );

  const nextVersion = parseInt(maxVersionResult.rows[0].max_version) + 1;

  const result = await query(
    `INSERT INTO agent_versions (agent_id, version, config, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [agentId, nextVersion, JSON.stringify(config), createdBy]
  );

  await query("UPDATE agents SET version = $1, updated_at = NOW() WHERE id = $2", [nextVersion, agentId]);

  return result.rows[0];
}

export async function getAgentVersions(agentId) {
  const result = await query(
    "SELECT * FROM agent_versions WHERE agent_id = $1 ORDER BY version DESC",
    [agentId]
  );

  return result.rows;
}

export async function getAgentVersion(agentId, version) {
  const result = await query(
    "SELECT * FROM agent_versions WHERE agent_id = $1 AND version = $2",
    [agentId, version]
  );

  return result.rows[0] || null;
}

export async function publishAgentVersion(agentId, version) {
  const versionResult = await query(
    "SELECT config FROM agent_versions WHERE agent_id = $1 AND version = $2",
    [agentId, version]
  );

  if (versionResult.rows.length === 0) {
    throw new Error("Version not found");
  }

  const config = versionResult.rows[0].config;

  await query("BEGIN");

  try {
    await query("UPDATE agents SET version = $1, updated_at = NOW() WHERE id = $2", [version, agentId]);

    const configData = typeof config === "string" ? JSON.parse(config) : config;

    const fields = [];
    const values = [];
    let idx = 1;

    if (configData.stt_provider !== undefined) { fields.push(`stt_provider = $${idx++}`); values.push(configData.stt_provider); }
    if (configData.stt_model !== undefined) { fields.push(`stt_model = $${idx++}`); values.push(configData.stt_model); }
    if (configData.stt_language !== undefined) { fields.push(`stt_language = $${idx++}`); values.push(configData.stt_language); }
    if (configData.llm_provider !== undefined) { fields.push(`llm_provider = $${idx++}`); values.push(configData.llm_provider); }
    if (configData.llm_model !== undefined) { fields.push(`llm_model = $${idx++}`); values.push(configData.llm_model); }
    if (configData.llm_temperature !== undefined) { fields.push(`llm_temperature = $${idx++}`); values.push(configData.llm_temperature); }
    if (configData.llm_max_tokens !== undefined) { fields.push(`llm_max_tokens = $${idx++}`); values.push(configData.llm_max_tokens); }
    if (configData.tts_provider !== undefined) { fields.push(`tts_provider = $${idx++}`); values.push(configData.tts_provider); }
    if (configData.tts_model !== undefined) { fields.push(`tts_model = $${idx++}`); values.push(configData.tts_model); }
    if (configData.voice_id !== undefined) { fields.push(`voice_id = $${idx++}`); values.push(configData.voice_id); }
    if (configData.system_prompt !== undefined) { fields.push(`system_prompt = $${idx++}`); values.push(configData.system_prompt); }
    if (configData.first_message !== undefined) { fields.push(`first_message = $${idx++}`); values.push(configData.first_message); }
    if (configData.language !== undefined) { fields.push(`language = $${idx++}`); values.push(configData.language); }

    if (fields.length > 0) {
      values.push(agentId);
      await query(`UPDATE agents SET ${fields.join(", ")}, updated_at = NOW() WHERE id = $${idx}`, values);
    }

    await query("COMMIT");
  } catch (err) {
    await query("ROLLBACK");
    throw err;
  }
}

export async function rollbackAgent(agentId, targetVersion) {
  const versionResult = await query(
    "SELECT config FROM agent_versions WHERE agent_id = $1 AND version = $2",
    [agentId, targetVersion]
  );

  if (versionResult.rows.length === 0) {
    throw new Error("Target version not found");
  }

  await publishAgentVersion(agentId, targetVersion);
}

export async function compareVersions(agentId, versionA, versionB) {
  const resultA = await getAgentVersion(agentId, versionA);
  const resultB = await getAgentVersion(agentId, versionB);

  if (!resultA || !resultB) {
    throw new Error("One or both versions not found");
  }

  const configA = typeof resultA.config === "string" ? JSON.parse(resultA.config) : resultA.config;
  const configB = typeof resultB.config === "string" ? JSON.parse(resultB.config) : resultB.config;

  const changes = {};

  for (const key of new Set([...Object.keys(configA), ...Object.keys(configB)])) {
    if (configA[key] !== configB[key]) {
      changes[key] = { from: configA[key], to: configB[key] };
    }
  }

  return {
    versionA: { version: versionA, config: configA, createdBy: resultA.created_by, createdAt: resultA.created_at },
    versionB: { version: versionB, config: configB, createdBy: resultB.created_by, createdAt: resultB.created_at },
    changes
  };
}
