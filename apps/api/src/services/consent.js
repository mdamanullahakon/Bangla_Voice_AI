import { query } from "../db.js";

const REGION_CONSENT_RULES = {
  "BD": { requiresConsent: true, onePartyConsent: true, message: "This call may be recorded for quality purposes." },
  "US": { requiresConsent: true, onePartyConsent: false, message: "This call is being recorded for quality assurance and training." },
  "UK": { requiresConsent: true, onePartyConsent: false, message: "Please be aware that this call is being recorded." },
  "EU": { requiresConsent: true, onePartyConsent: false, message: "This call is recorded with your consent for service improvement." },
  "IN": { requiresConsent: true, onePartyConsent: true, message: "This call is being recorded for quality purposes." },
  "AU": { requiresConsent: true, onePartyConsent: false, message: "This call is being recorded for training and quality purposes." }
};

export async function getConsentConfig(tenantId) {
  const result = await query(
    `SELECT recording_consent_enabled, recording_consent_text, locale
     FROM tenant_settings WHERE tenant_id = $1`,
    [tenantId]
  );

  if (result.rows.length === 0) {
    return {
      recordingConsentEnabled: true,
      recordingConsentText: "This call is being recorded for quality assurance.",
      locale: "bn-BD",
      regionalRules: REGION_CONSENT_RULES
    };
  }

  const row = result.rows[0];
  return {
    recordingConsentEnabled: row.recording_consent_enabled,
    recordingConsentText: row.recording_consent_text,
    locale: row.locale,
    regionalRules: REGION_CONSENT_RULES
  };
}

export async function updateConsentConfig(tenantId, config) {
  const fields = [];
  const values = [];
  let idx = 1;

  if (config.recordingConsentEnabled !== undefined) { fields.push(`recording_consent_enabled = $${idx++}`); values.push(config.recordingConsentEnabled); }
  if (config.recordingConsentText !== undefined) { fields.push(`recording_consent_text = $${idx++}`); values.push(config.recordingConsentText); }
  if (config.locale !== undefined) { fields.push(`locale = $${idx++}`); values.push(config.locale); }

  if (fields.length === 0) return;

  const allParams = [...values, tenantId];
  const tenantIdx = allParams.length;

  await query(
    `INSERT INTO tenant_settings (tenant_id, recording_consent_enabled, recording_consent_text, locale)
     VALUES ($${tenantIdx}, $1, $2, $3)
     ON CONFLICT (tenant_id) DO UPDATE SET ${fields.join(", ")}, updated_at = NOW()`,
    allParams
  );
}

export function getRegionalConsent(region) {
  return REGION_CONSENT_RULES[region] || REGION_CONSENT_RULES.US;
}

export function getConsentMessage(tenantConfig, region = null) {
  if (!tenantConfig.recordingConsentEnabled) return null;

  if (region && REGION_CONSENT_RULES[region]) {
    return REGION_CONSENT_RULES[region].message;
  }

  return tenantConfig.recordingConsentText;
}

export async function recordConsent(callId, consentGiven, consentType = "verbal") {
  await query(
    `INSERT INTO consent_records (call_id, consent_given, consent_type, consent_timestamp)
     VALUES ($1, $2, $3, NOW())`,
    [callId, consentGiven, consentType]
  );
}
