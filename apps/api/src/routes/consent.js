import { Router } from "express";
import { getConsentConfig, updateConsentConfig, getRegionalConsent, getConsentMessage, recordConsent } from "../services/consent.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/config", authMiddleware, async (req, res) => {
  try {
    const config = await getConsentConfig(req.user.tenantId);
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/config", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    await updateConsentConfig(req.user.tenantId, req.body);
    const config = await getConsentConfig(req.user.tenantId);
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/regional/:region", async (req, res) => {
  try {
    const rules = getRegionalConsent(req.params.region);
    res.json({ region: req.params.region, ...rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/message", authMiddleware, async (req, res) => {
  try {
    const config = await getConsentConfig(req.user.tenantId);
    const message = getConsentMessage(config, req.body.region);
    res.json({ message, enabled: !!message });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/record", authMiddleware, async (req, res) => {
  try {
    const { callId, consentGiven, consentType } = req.body;
    await recordConsent(callId, consentGiven !== false, consentType || "verbal");
    res.status(201).json({ message: "Consent recorded" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as consentRouter };
