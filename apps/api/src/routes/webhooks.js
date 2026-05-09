import { Router } from "express";
import {
  createCallSession,
  getCallByProviderCallId,
  updateCallStatus,
  logCallAudit
} from "../repositories/callsRepo.js";
import { addTranscriptEvent, getTranscriptByCallId } from "../repositories/transcriptsRepo.js";
import { verifyTwilioRequest } from "../services/twilioSignature.js";
import { normalizePhoneLoose } from "../utils/phoneBd.js";
import { query, shouldUseMemoryFallback } from "../db.js";
import { generateCallSummary, saveCallSummary } from "../services/summarization.js";
import { analyzeTranscriptSentiment } from "../services/sentiment.js";
import { rateLimit } from "../middleware/rateLimit.js";
import logger from "../services/logger.js";

export const webhooksRouter = Router();

const webhookRateLimit = rateLimit({ windowMs: 60000, max: 60 });

const TWILIO_OUTBOUND_SAY =
  process.env.TWILIO_OUTBOUND_SAY_TEXT ||
  "Assalamualaikum. This is your Bangla voice assistant call.";

function isSignatureRequired() {
  const raw = (process.env.TWILIO_SIGNATURE_REQUIRED || "true").toLowerCase();
  return raw !== "false" && raw !== "0";
}

async function recordWebhookEvent(eventType, providerEventId, payload, tenantId = null) {
  if (shouldUseMemoryFallback()) {
    return { id: "mem-" + Date.now(), status: "received" };
  }
  try {
    const result = await query(
      `insert into webhook_events (tenant_id, event_type, provider_event_id, payload, status)
       values ($1, $2, $3, $4, 'received')
       on conflict (provider_event_id) do update set status = 'processing'
       returning id, status`,
      [tenantId, eventType, providerEventId, JSON.stringify(payload)]
    );
    return result.rows[0];
  } catch (err) {
    if (err.code === "23505") return { status: "duplicate" };
    throw err;
  }
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

webhooksRouter.post("/telephony/twiml/outbound", (req, res) => {
  const { agentId, tenantId } = req.query;
  const orchestratorUrl = process.env.ORCHESTRATOR_URL || "http://localhost:4001";
  
  if (agentId && tenantId) {
    const streamUrl = `${orchestratorUrl}/v1/telephony/twilio/connect`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="wss://${new URL(orchestratorUrl).host}/v1/telephony/twilio/stream">
      <Parameter name="agentId" value="${escapeXml(agentId)}" />
      <Parameter name="tenantId" value="${escapeXml(tenantId)}" />
    </Stream>
  </Connect>
</Response>`;
    res.set("Content-Type", "text/xml");
    return res.status(200).send(xml);
  }

  const message = TWILIO_OUTBOUND_SAY;
  const escaped = escapeXml(message);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">${escaped}</Say>
  <Pause length="1"/>
  <Hangup/>
</Response>`;

  res.set("Content-Type", "text/xml");
  return res.status(200).send(xml);
});

function getNormalizedCallStatus(raw) {
  const value = String(raw || "").toLowerCase();
  if (!value) return "unknown";
  if (["queued", "initiated", "ringing", "in-progress", "completed", "busy", "failed", "no-answer", "canceled"].includes(value)) {
    return value;
  }
  return "unknown";
}

webhooksRouter.post("/telephony/inbound", webhookRateLimit, async (req, res) => {
  if (isSignatureRequired()) {
    const signatureResult = verifyTwilioRequest(req);
    if (!signatureResult.ok) {
      return res.status(401).json({ error: "Invalid telephony signature." });
    }
  }

  const payload = req.body || {};
  const providerEventId = payload.callSid || payload.CallSid || `inbound-${Date.now()}`;
  
  const event = await recordWebhookEvent("inbound", providerEventId, payload);
  if (event.status === "duplicate") return res.json({ accepted: true, event: "duplicate" });

  const fromRaw = payload.from || payload.From || payload.caller || "unknown";
  const toRaw = payload.to || payload.To || payload.called || "unknown";
  const from = normalizePhoneLoose(fromRaw);
  const to = normalizePhoneLoose(toRaw);

  const tenantId = process.env.DEFAULT_TENANT_ID || "default-tenant-0000";
  const callSession = await createCallSession({
    tenantId,
    direction: "inbound",
    fromNumber: from,
    toNumber: to,
    providerCallId: providerEventId,
    status: "ringing",
    startedAt: new Date().toISOString()
  });

  const orchestratorUrl = process.env.ORCHESTRATOR_URL || "http://localhost:4001";
  const agentId = payload.agentId || "default";
  
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Connecting you to the assistant...</Say>
  <Connect>
    <Stream url="wss://${new URL(orchestratorUrl).host}/v1/telephony/twilio/stream/${escapeXml(providerEventId)}">
      <Parameter name="agentId" value="${escapeXml(agentId)}" />
      <Parameter name="tenantId" value="${escapeXml(tenantId)}" />
      <Parameter name="callSid" value="${escapeXml(providerEventId)}" />
    </Stream>
  </Connect>
</Response>`;

  res.set("Content-Type", "text/xml");
  return res.status(200).send(twiml);
});

webhooksRouter.post("/telephony/status", webhookRateLimit, async (req, res) => {
  if (isSignatureRequired()) {
    const signatureResult = verifyTwilioRequest(req);
    if (!signatureResult.ok) {
      return res.status(401).json({ error: "Invalid telephony signature." });
    }
  }

  const payload = req.body || {};
  const providerEventId = payload.callSid || payload.CallSid || `status-${Date.now()}`;
  const status = getNormalizedCallStatus(payload.status || payload.CallStatus || "unknown");
  const endedStatuses = new Set(["completed", "busy", "failed", "no_answer", "canceled"]);

  const event = await recordWebhookEvent("status", providerEventId, payload);
  if (event.status === "duplicate") return res.json({ accepted: true, event: "duplicate" });

  const existing = await getCallByProviderCallId(providerEventId);
  if (!existing) {
    return res.status(404).json({
      accepted: false,
      error: "Call session not found for provider call id."
    });
  }

  const endedAt = endedStatuses.has(status) ? new Date().toISOString() : null;
  
  try {
    const updated = await updateCallStatus(existing.id, status, endedAt, existing.tenantId);

    if (endedStatuses.has(status)) {
      generateCallSummaryAsync(existing.id, existing.tenantId);
    }

    return res.json({
      accepted: true,
      event: "call_status_updated",
      callId: existing.id,
      providerCallId: providerEventId,
      status: updated?.status || status
    });
  } catch (error) {
    logger.error({ msg: "[webhook] status update failed", err: error.message, callId: existing?.id });
    return res.status(500).json({ accepted: false, error: "Internal server error" });
  }
});

async function generateCallSummaryAsync(callId, tenantId) {
  try {
    const transcripts = await getTranscriptByCallId(callId);
    if (!transcripts || transcripts.length === 0) return;

    const fullText = transcripts.map(t => `[${t.speaker}]: ${t.content}`).join("\n");
    if (fullText.length < 20) return;

    const summary = await generateCallSummary(fullText, { status: "completed" });
    const sentiment = await analyzeTranscriptSentiment(fullText);

    await saveCallSummary(callId, summary, sentiment);
    logger.info({ msg: "[summary] Generated for call", callId });
  } catch (err) {
    logger.error({ msg: "[summary] Failed for call", callId, err: err.message });
  }
}

webhooksRouter.post("/telephony/transcript", webhookRateLimit, async (req, res) => {
  if (isSignatureRequired()) {
    const signatureResult = verifyTwilioRequest(req);
    if (!signatureResult.ok) {
      return res.status(401).json({ error: "Invalid telephony signature." });
    }
  }

  const payload = req.body || {};
  const providerEventId = payload.callSid || payload.CallSid || `transcript-${Date.now()}`;
  const event = await recordWebhookEvent("transcript", providerEventId, payload);
  if (event.status === "duplicate") return res.json({ accepted: true, event: "duplicate" });

  const call = await getCallByProviderCallId(providerEventId);
  if (!call) {
    return res.status(404).json({
      accepted: false,
      error: "Call session not found for transcript ingestion."
    });
  }

  try {
    const transcript = await addTranscriptEvent({
      callId: call.id,
      speaker: payload.speaker || "user",
      content: payload.text || payload.content || "",
      language: payload.language || "bn-BD",
      startedAt: payload.startedAt || null,
      endedAt: payload.endedAt || null
    });

    return res.status(201).json({
      accepted: true,
      event: "transcript_ingested",
      transcript
    });
  } catch (error) {
    logger.error({ msg: "[webhook] transcript ingestion failed", err: error.message, callId: call?.id });
    return res.status(500).json({ accepted: false, error: "Internal server error" });
  }
});
