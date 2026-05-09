import express from "express";
import cors from "cors";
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
import { getDbHealth } from "./db.js";
import { getReadinessReport } from "./services/readiness.js";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);
dotenv.config({ path: path.resolve(currentDirPath, "../.env.test") });

export function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(rateLimit({ windowMs: 60000, max: 1000 }));

  app.get("/health", (_req, res) => {
    const db = getDbHealth();
    res.json({ ok: true, service: "bangla-voice-api", timestamp: new Date().toISOString(), database: db });
  });

  app.get("/v1/bootstrap", (_req, res) => {
    res.json({ message: "Bangla Voice AI Platform", version: "0.1.0" });
  });

  app.get("/v1/readiness", async (_req, res) => {
    return res.json(await getReadinessReport());
  });

  app.use("/v1/agents", agentsRouter);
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
  app.use("/v1/auth", authRouter);
  app.use("/v1/agents", agentVersionsRouter);
  app.use("/v1/squads", squadsRouter);
  app.use("/v1/ab-tests", abTestingRouter);
  app.use("/v1/recordings", recordingsRouter);
  app.use("/v1/consent", consentRouter);
  app.use("/v1/analytics", analyticsRouter);
  app.use("/v1/crm", crmRouter);
  app.use("/v1/structured-outputs", structuredOutputsRouter);
  app.use("/v1/campaigns", campaignsRouter);
  app.use("/v1/chat", chatRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
