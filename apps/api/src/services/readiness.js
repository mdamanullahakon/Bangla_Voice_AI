import { getDbHealth, query, shouldUseMemoryFallback } from "../db.js";
import { isTwilioOutboundConfigured } from "./twilioClient.js";
import { auditSecrets } from "../repositories/settingsRepo.js";

function checkRequired(value) {
  return Boolean(value && String(value).trim());
}

export async function getMonitoringMetrics() {
  const dbHealth = getDbHealth();
  const alerts = [];
  let status = "healthy";

  // 1. DB Health Check
  if (dbHealth.mode !== "postgres" || !dbHealth.connected) {
    status = "critical";
    alerts.push("Database connection lost or in memory mode");
  }

  // 2. Webhook Failure Rate Check (if DB is available)
  let failureRate = 0;
  let totalEvents = 0;
  let failedEvents = 0;

  if (!shouldUseMemoryFallback()) {
    try {
      // Count failed events in last 1 hour
      const failedResult = await query(
        `select count(*) from webhook_events where status = 'failed' and created_at > now() - interval '1 hour'`
      );
      failedEvents = parseInt(failedResult.rows[0].count, 10);

      // Count total events in last 1 hour
      const totalResult = await query(
        `select count(*) from webhook_events where created_at > now() - interval '1 hour'`
      );
      totalEvents = parseInt(totalResult.rows[0].count, 10);

      if (totalEvents > 0) {
        failureRate = (failedEvents / totalEvents) * 100;
      }

      if (failureRate > 10) {
        status = "critical";
        alerts.push(`High webhook failure rate: ${failureRate.toFixed(1)}%`);
      } else if (failureRate > 5) {
        if (status !== "critical") status = "degraded";
        alerts.push(`Elevated webhook failure rate: ${failureRate.toFixed(1)}%`);
      }
    } catch (err) {
      status = "critical";
      alerts.push("Failed to calculate webhook metrics");
    }
  }

  // 3. Twilio Config Check
  if (!isTwilioOutboundConfigured()) {
    if (status === "healthy") status = "degraded";
    alerts.push("Twilio outbound not fully configured");
  }

  // 4. Secrets Audit (Day-23)
  try {
    const secretsAudit = await auditSecrets();
    if (secretsAudit.weakKeys > 0) {
      if (status === "healthy") status = "degraded";
      alerts.push(`${secretsAudit.weakKeys} environment secrets using default values`);
    }
  } catch (err) {
    console.error(`Secrets audit failed: ${err.message}`);
  }

  return {
    status,
    alerts,
    metrics: {
      databaseMode: dbHealth.mode,
      webhookFailureRate: `${failureRate.toFixed(1)}%`,
      recentFailures: failedEvents,
      totalRecentEvents: totalEvents
    }
  };
}

export async function getReadinessReport() {
  const db = getDbHealth();
  const checks = {
    internalApiKey: checkRequired(process.env.INTERNAL_API_KEY),
    databaseUrl: checkRequired(process.env.DATABASE_URL),
    twilioAccountSid: checkRequired(process.env.TWILIO_ACCOUNT_SID),
    twilioAuthToken: checkRequired(process.env.TWILIO_AUTH_TOKEN),
    twilioFromNumber: checkRequired(process.env.TWILIO_FROM_NUMBER),
    twilioOutboundTwimlUrl: checkRequired(process.env.TWILIO_OUTBOUND_TWIML_URL)
  };

  const blockers = [];
  if (!checks.internalApiKey) blockers.push("INTERNAL_API_KEY missing");
  if (!checks.databaseUrl) blockers.push("DATABASE_URL missing");
  if (!checks.twilioAccountSid) blockers.push("TWILIO_ACCOUNT_SID missing");
  if (!checks.twilioAuthToken) blockers.push("TWILIO_AUTH_TOKEN missing");
  if (!checks.twilioFromNumber) blockers.push("TWILIO_FROM_NUMBER missing");
  if (!checks.twilioOutboundTwimlUrl)
    blockers.push("TWILIO_OUTBOUND_TWIML_URL missing");
  if (db.mode !== "postgres") blockers.push("Database is not in postgres mode");

  const scoreBase = Object.values(checks).filter(Boolean).length;
  const score = Math.round((scoreBase / Object.keys(checks).length) * 100);

  return {
    readyForPilot: blockers.length === 0 && isTwilioOutboundConfigured(),
    score,
    checks,
    database: db,
    twilioOutboundConfigured: isTwilioOutboundConfigured(),
    blockers
  };
}
