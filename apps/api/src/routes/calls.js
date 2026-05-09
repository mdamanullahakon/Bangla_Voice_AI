import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import {
  attachProviderCallId,
  createCallSession,
  listCalls,
  listCallAuditLogs,
  getCallById
} from "../repositories/callsRepo.js";
import { listTranscriptsByCallId } from "../repositories/transcriptsRepo.js";
import { normalizeOutboundToNumber } from "../utils/phoneBd.js";
import {
  createTwilioOutboundCall,
  isTwilioOutboundConfigured
} from "../services/twilioClient.js";

export const callsRouter = Router();

callsRouter.use(authenticateRequest);

callsRouter.get("/", requireScope("read"), async (req, res) => {
  const requestedLimit = Number(req.query.limit || 50);
  const limit = Number.isNaN(requestedLimit) ? 50 : Math.max(1, Math.min(requestedLimit, 200));

  const items = await listCalls(req.tenant.id, limit);
  return res.json({ items });
});

callsRouter.post("/outbound", requireScope("write"), async (req, res) => {
  const body = req.body || {};
  if (!body.toNumber) {
    return res.status(400).json({ error: "toNumber is required." });
  }

  const allowInternational = Boolean(body.allowInternational);
  const toResult = normalizeOutboundToNumber(body.toNumber, { allowInternational });
  if (!toResult.ok) {
    return res.status(400).json({ error: toResult.error });
  }

  const session = await createCallSession({
    tenantId: req.tenant.id,
    agentId: body.agentId || null,
    direction: "outbound",
    fromNumber: body.fromNumber || "unconfigured",
    toNumber: toResult.e164,
    providerCallId: body.providerCallId || null,
    status: "queued",
    metadata: body.metadata
  });

  const statusCallbackBase = process.env.TWILIO_STATUS_CALLBACK_BASE_URL;
  const statusCallbackUrl = statusCallbackBase
    ? `${statusCallbackBase.replace(/\/$/, "")}/v1/webhooks/telephony/status`
    : null;
  const triggerProvider = body.triggerProvider !== false;

  const orchestratorUrl = process.env.ORCHESTRATOR_URL || "http://localhost:4001";
  const baseUrl = process.env.BASE_URL || "http://localhost:4000";
  const twimlUrl = `${baseUrl}/v1/webhooks/telephony/twiml/outbound?agentId=${body.agentId || ''}&tenantId=${req.tenant.id}`;

  if (triggerProvider && isTwilioOutboundConfigured() && body.agentId) {
    try {
      const twilioCall = await createTwilioOutboundCall({
        toNumber: toResult.e164,
        twimlUrl,
        statusCallbackUrl
      });

      const updatedSession = await attachProviderCallId(
        session.id,
        twilioCall.sid,
        "initiated",
        req.tenant.id
      );

      return res.status(201).json({
        accepted: true,
        session: updatedSession || session,
        normalizedTo: toResult.e164,
        region: toResult.region,
        provider: "twilio",
        providerCallId: twilioCall.sid,
        orchestrator: orchestratorUrl,
        nextAction: "wait_for_status_webhook"
      });
    } catch (error) {
      return res.status(502).json({
        accepted: false,
        session,
        normalizedTo: toResult.e164,
        error: error.message || "Twilio outbound request failed."
      });
    }
  }

  if (triggerProvider && isTwilioOutboundConfigured()) {
    try {
      const twilioCall = await createTwilioOutboundCall({
        toNumber: toResult.e164,
        statusCallbackUrl
      });

      const updatedSession = await attachProviderCallId(
        session.id,
        twilioCall.sid,
        "initiated",
        req.tenant.id
      );

      return res.status(201).json({
        accepted: true,
        session: updatedSession || session,
        normalizedTo: toResult.e164,
        region: toResult.region,
        provider: "twilio",
        providerCallId: twilioCall.sid,
        nextAction: "wait_for_status_webhook"
      });
    } catch (error) {
      return res.status(502).json({
        accepted: false,
        session,
        normalizedTo: toResult.e164,
        error: error.message || "Twilio outbound request failed."
      });
    }
  }

  return res.status(201).json({
    accepted: true,
    session,
    normalizedTo: toResult.e164,
    region: toResult.region,
    nextAction: triggerProvider ? "twilio_not_configured" : "trigger_telephony_provider"
  });
});

callsRouter.get("/:id/transcripts", requireScope("read"), async (req, res) => {
  const call = await getCallById(req.params.id, req.tenant.id);
  if (!call) return res.status(404).json({ error: "Call not found" });

  const requestedLimit = Number(req.query.limit || 100);
  const limit = Number.isNaN(requestedLimit) ? 100 : Math.max(1, Math.min(requestedLimit, 500));
  const offset = Number(req.query.offset || 0);
  const search = req.query.search || null;

  const items = await listTranscriptsByCallId(req.params.id, limit, offset, search);
  return res.json({ items });
});

callsRouter.get("/:id/audit", requireScope("read"), async (req, res) => {
  const requestedLimit = Number(req.query.limit || 50);
  const limit = Number.isNaN(requestedLimit) ? 50 : Math.max(1, Math.min(requestedLimit, 200));

  const items = await listCallAuditLogs(req.params.id, req.tenant.id, limit);
  return res.json({ items });
});
