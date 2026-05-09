import { Router } from "express";
import { createAgentVersion, getAgentVersions, getAgentVersion, publishAgentVersion, rollbackAgent, compareVersions } from "../services/agentVersions.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { auditLog } from "../services/auditLog.js";

const router = Router();

router.use(authMiddleware);

router.post("/:agentId/versions", requireRole("admin", "member"), async (req, res) => {
  try {
    const version = await createAgentVersion(req.params.agentId, req.body.config || req.body, req.user.email);
    await auditLog(req.user.tenantId, req.user.id, "agent.version.created", "agent", { agentId: req.params.agentId, version: version.version });
    res.status(201).json(version);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:agentId/versions", requireRole("admin", "member"), async (req, res) => {
  try {
    const versions = await getAgentVersions(req.params.agentId);
    res.json(versions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:agentId/versions/:version", requireRole("admin", "member"), async (req, res) => {
  try {
    const version = await getAgentVersion(req.params.agentId, parseInt(req.params.version));
    if (!version) return res.status(404).json({ error: "Version not found" });
    res.json(version);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:agentId/versions/:version/publish", requireRole("admin"), async (req, res) => {
  try {
    await publishAgentVersion(req.params.agentId, parseInt(req.params.version));
    await auditLog(req.user.tenantId, req.user.id, "agent.version.published", "agent", { agentId: req.params.agentId, version: req.params.version });
    res.json({ message: `Version ${req.params.version} published` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:agentId/rollback", requireRole("admin"), async (req, res) => {
  try {
    const { targetVersion } = req.body;
    await rollbackAgent(req.params.agentId, targetVersion);
    await auditLog(req.user.tenantId, req.user.id, "agent.rolled_back", "agent", { agentId: req.params.agentId, targetVersion });
    res.json({ message: `Rolled back to version ${targetVersion}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:agentId/versions/compare", requireRole("admin", "member"), async (req, res) => {
  try {
    const { a, b } = req.query;
    if (!a || !b) return res.status(400).json({ error: "Query params 'a' and 'b' are required" });

    const comparison = await compareVersions(req.params.agentId, parseInt(a), parseInt(b));
    res.json(comparison);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as agentVersionsRouter };
