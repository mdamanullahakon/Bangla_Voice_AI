import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import { agentsRouter } from "./routes/agents.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { callsRouter } from "./routes/calls.js";
import { transcriptsRouter } from "./routes/transcripts.js";
import { monitoringRouter } from "./routes/monitoring.js";
import { billingRouter } from "./routes/billing.js";
import { settingsRouter } from "./routes/settings.js";
import { toolsRouter } from "./routes/tools.js";
import { knowledgeRouter } from "./routes/knowledge.js";
import { phoneNumbersRouter } from "./routes/phoneNumbers.js";
import { simulationsRouter } from "./routes/simulations.js";
import { monitorsRouter } from "./routes/monitors.js";
import { authRouter } from "./routes/auth.js";
import { squadsRouter } from "./routes/squads.js";
import { abTestingRouter } from "./routes/abTesting.js";
import { agentVersionsRouter } from "./routes/agentVersions.js";
import { recordingsRouter } from "./routes/recordings.js";
import { consentRouter } from "./routes/consent.js";
import { analyticsRouter } from "./routes/analytics.js";
import { crmRouter } from "./routes/crm.js";
import { structuredOutputsRouter } from "./routes/structuredOutputs.js";
import { campaignsRouter } from "./routes/campaigns.js";
import { chatRouter } from "./routes/chat.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { ipBlockMiddleware } from "./middleware/security.js";
import { requestLogger } from "./services/logger.js";
import { sseHandler } from "./services/sse.js";
import { getDbHealth } from "./db.js";
import { getReadinessReport } from "./services/readiness.js";
import { processWebhookRetries } from "./services/webhookRetry.js";
import { openaiHealth } from "./services/openai.js";
import { deepgramHealth } from "./services/deepgram.js";
import { elevenlabsHealth } from "./services/elevenlabs.js";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);
dotenv.config({ path: path.resolve(currentDirPath, "../.env") });

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.set("trust proxy", 1);

app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === "production",
  crossOriginEmbedderPolicy: false
}));
app.use(cors({
  origin: process.env.DASHBOARD_URL || "http://localhost:5173",
  credentials: true
}));
app.use(compression());
app.use(express.json({
  limit: "10mb",
  verify: (req, _res, buf) => {
    req.rawBody = buf.toString();
  }
}));
app.use(express.urlencoded({
  extended: true,
  limit: "10mb",
  verify: (req, _res, buf) => {
    if (!req.rawBody) req.rawBody = buf.toString();
  }
}));
app.use(cookieParser());
app.use(ipBlockMiddleware);
app.use(requestLogger);
app.use(rateLimit({ windowMs: 60000, max: 200 }));

app.get("/health", async (_req, res) => {
  const db = getDbHealth();
  const providers = {
    openai: process.env.OPENAI_API_KEY ? "configured" : "missing",
    deepgram: process.env.DEEPGRAM_API_KEY ? "configured" : "missing",
    elevenlabs: process.env.ELEVENLABS_API_KEY ? "configured" : "missing",
    twilio: (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) ? "configured" : "missing"
  };

  res.json({
    ok: true,
    service: "bangla-voice-api",
    timestamp: new Date().toISOString(),
    database: db,
    providers
  });
});

app.get("/v1/bootstrap", (_req, res) => {
  res.json({
    message: "Bangla Voice AI Platform",
    version: "0.1.0",
    features: [
      "Agent management with STT/LLM/TTS pipeline config",
      "Real-time voice orchestrator (WebSocket)",
      "Tool calling (API request, transfer, SMS, DTMF)",
      "Knowledge bases with RAG",
      "Phone number management (Twilio)",
      "Call logs with transcripts and audit trails",
      "Simulations for testing",
      "Monitoring with alerts and notifiers",
      "Billing and usage metering with Stripe",
      "Bangladesh mobile number normalization",
      "User authentication with JWT",
      "Squads for multi-agent handoffs",
      "A/B testing for agent variants",
      "Agent versioning with rollback",
      "Call recording with S3 storage",
      "Consent flow for compliance",
      "CRM integrations (Salesforce, HubSpot)",
      "Structured outputs with JSON Schema extraction",
      "Post-call summarization and sentiment analysis",
      "Voicemail detection in real-time pipeline",
      "Campaign management for batch outbound calling",
      "Standalone chat API (OpenAI-compatible)",
      "Simulation evaluation engine with pass/fail criteria",
      "Security hardening with helmet and rate limiting",
      "Centralized logging with Winston"
    ]
  });
});

app.get("/v1/readiness", async (_req, res) => {
  return res.json(await getReadinessReport());
});

app.get("/v1/health/providers", async (_req, res) => {
  const [openai, deepgram, elevenlabs] = await Promise.allSettled([
    openaiHealth(),
    deepgramHealth(),
    elevenlabsHealth()
  ]);

  res.json({
    openai: openai.status === "fulfilled" ? openai.value : { status: "error" },
    deepgram: deepgram.status === "fulfilled" ? deepgram.value : { status: "error" },
    elevenlabs: elevenlabs.status === "fulfilled" ? elevenlabs.value : { status: "error" }
  });
});

app.use("/v1/auth", authRouter);
app.use("/v1/agents", agentsRouter);
app.use("/v1/agents", agentVersionsRouter);
app.use("/v1/calls", callsRouter);
app.use("/v1/webhooks", webhooksRouter);
app.use("/v1/transcripts", transcriptsRouter);
app.use("/v1/monitoring", monitoringRouter);
app.use("/v1/billing", billingRouter);
app.use("/v1/settings", settingsRouter);
app.use("/v1/tools", toolsRouter);
app.use("/v1/knowledge", knowledgeRouter);
app.use("/v1/phone-numbers", phoneNumbersRouter);
app.use("/v1/simulations", simulationsRouter);
app.use("/v1/monitors", monitorsRouter);
app.use("/v1/squads", squadsRouter);
app.use("/v1/ab-tests", abTestingRouter);
app.use("/v1/recordings", recordingsRouter);
app.use("/v1/consent", consentRouter);
app.use("/v1/analytics", analyticsRouter);
app.use("/v1/crm", crmRouter);
app.use("/v1/structured-outputs", structuredOutputsRouter);
app.use("/v1/campaigns", campaignsRouter);
app.use("/v1/chat", chatRouter);

app.get("/v1/events", sseHandler);

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(`[api] running on http://localhost:${PORT}`);
});

const retryInterval = setInterval(() => {
  processWebhookRetries();
}, 60000);

function gracefulShutdown(signal) {
  console.log(`[api] ${signal} received, shutting down gracefully...`);
  clearInterval(retryInterval);
  server.close(() => {
    console.log("[api] HTTP server closed");
    process.exit(0);
  });
  setTimeout(() => {
    console.error("[api] Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
