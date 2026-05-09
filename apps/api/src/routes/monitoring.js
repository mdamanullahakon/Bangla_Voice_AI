import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { getMonitoringMetrics, getReadinessReport } from "../services/readiness.js";
import logger from "../services/logger.js";

export const monitoringRouter = Router();

// Health check is already in server.js, this is for detailed monitoring
monitoringRouter.get("/metrics", authenticateRequest, requireScope("read"), async (_req, res) => {
  try {
    const metrics = await getMonitoringMetrics();
    res.json(metrics);
  } catch (err) {
    logger.error({ msg: "Monitoring metrics failed", err: err.message });
    res.status(500).json({ error: "Failed to load metrics." });
  }
});

monitoringRouter.get("/readiness", async (_req, res) => {
  try {
    const report = await getReadinessReport();
    res.json(report);
  } catch (err) {
    logger.error({ msg: "Readiness check failed", err: err.message });
    res.status(500).json({ error: "Failed to load readiness." });
  }
});
