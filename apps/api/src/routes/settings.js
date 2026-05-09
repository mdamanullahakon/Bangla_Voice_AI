import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { getTenantSettings, updateTenantSettings, auditSecrets } from "../repositories/settingsRepo.js";
import logger from "../services/logger.js";

export const settingsRouter = Router();

settingsRouter.use(authenticateRequest);

settingsRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    const settings = await getTenantSettings(req.tenant.id);
    res.json(settings);
  } catch (err) {
    logger.error({ msg: "Settings load failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to load settings." });
  }
});

settingsRouter.put("/", requireScope("write"), async (req, res) => {
  try {
    const updated = await updateTenantSettings(req.tenant.id, req.body);
    res.json(updated);
  } catch (err) {
    logger.error({ msg: "Settings update failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to update settings." });
  }
});

settingsRouter.get("/audit/secrets", requireScope("read"), async (req, res) => {
  try {
    const audit = await auditSecrets();
    res.json(audit);
  } catch (err) {
    logger.error({ msg: "Secrets audit failed", err: err.message });
    res.json({ totalKeys: 0, weakKeys: 0, secrets: {} });
  }
});
