import { query, shouldUseMemoryFallback } from "../db.js";

const inMemorySettings = new Map();

function getDefaultSettings(tenantId) {
  return {
    tenantId,
    dataRetentionDays: 90,
    recordingConsentEnabled: true,
    recordingConsentText: "This call is being recorded for quality assurance.",
    locale: "bn-BD"
  };
}

export async function getTenantSettings(tenantId) {
  if (shouldUseMemoryFallback()) {
    if (!inMemorySettings.has(tenantId)) {
      inMemorySettings.set(tenantId, getDefaultSettings(tenantId));
    }
    return inMemorySettings.get(tenantId);
  }

  try {
    const result = await query(
      `select id, tenant_id, data_retention_days, recording_consent_enabled, 
              recording_consent_text, locale
       from tenant_settings
       where tenant_id = $1`,
      [tenantId]
    );

    if (result.rowCount === 0) {
      // Insert defaults
      const insertResult = await query(
        `insert into tenant_settings (tenant_id) values ($1)
         returning id, tenant_id, data_retention_days, recording_consent_enabled,
                   recording_consent_text, locale`,
        [tenantId]
      );
      return mapRow(insertResult.rows[0]);
    }

    return mapRow(result.rows[0]);
  } catch {
    return getDefaultSettings(tenantId);
  }
}

export async function updateTenantSettings(tenantId, payload) {
  const current = await getTenantSettings(tenantId);
  const merged = { ...current, ...payload };

  if (shouldUseMemoryFallback()) {
    inMemorySettings.set(tenantId, merged);
    return merged;
  }

  try {
    const result = await query(
      `update tenant_settings
       set data_retention_days = $2,
           recording_consent_enabled = $3,
           recording_consent_text = $4,
           locale = $5,
           updated_at = now()
       where tenant_id = $1
       returning id, tenant_id, data_retention_days, recording_consent_enabled,
                 recording_consent_text, locale`,
      [
        tenantId,
        merged.dataRetentionDays,
        merged.recordingConsentEnabled,
        merged.recordingConsentText,
        merged.locale
      ]
    );

    return mapRow(result.rows[0]);
  } catch {
    inMemorySettings.set(tenantId, merged);
    return merged;
  }
}

function mapRow(row) {
  return {
    tenantId: row.tenant_id,
    dataRetentionDays: row.data_retention_days,
    recordingConsentEnabled: row.recording_consent_enabled,
    recordingConsentText: row.recording_consent_text,
    locale: row.locale
  };
}

export async function auditSecrets() {
  const secrets = {};
  const keys = Object.keys(process.env).filter(k => 
    k.includes("KEY") || k.includes("TOKEN") || k.includes("SECRET") || k.includes("PASSWORD")
  );

  for (const key of keys) {
    const value = process.env[key];
    if (!value || value.includes("change_me") || value.includes("dev_")) {
      secrets[key] = { status: "weak", reason: "Default or placeholder value" };
    } else {
      secrets[key] = { status: "ok", masked: value.substring(0, 4) + "..." + value.substring(value.length - 2) };
    }
  }

  return {
    totalKeys: keys.length,
    weakKeys: Object.values(secrets).filter(s => s.status === "weak").length,
    secrets
  };
}
