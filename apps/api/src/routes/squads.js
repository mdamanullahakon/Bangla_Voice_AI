import { Router } from "express";
import { createSquad, getSquad, getSquads, updateSquad, deleteSquad, addSquadMember, removeSquadMember, getNextAgentInSquad } from "../services/squads.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authMiddleware);

router.post("/", requireRole("admin", "member"), async (req, res) => {
  try {
    const squad = await createSquad(req.user.tenantId, req.body);
    res.status(201).json(squad);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/", requireRole("admin", "member"), async (req, res) => {
  try {
    const squads = await getSquads(req.user.tenantId);
    res.json(squads);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", requireRole("admin", "member"), async (req, res) => {
  try {
    const squad = await getSquad(req.user.tenantId, req.params.id);
    if (!squad) return res.status(404).json({ error: "Squad not found" });
    res.json(squad);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", requireRole("admin"), async (req, res) => {
  try {
    const squad = await updateSquad(req.user.tenantId, req.params.id, req.body);
    if (!squad) return res.status(404).json({ error: "Squad not found" });
    res.json(squad);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    await deleteSquad(req.user.tenantId, req.params.id);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/members", requireRole("admin"), async (req, res) => {
  try {
    const { agentId, priority, condition } = req.body;
    await addSquadMember(req.params.id, agentId, priority || 0, condition);
    res.status(201).json({ message: "Member added" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id/members/:agentId", requireRole("admin"), async (req, res) => {
  try {
    await removeSquadMember(req.params.id, req.params.agentId);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/next-agent", requireRole("admin", "member"), async (req, res) => {
  try {
    const agent = await getNextAgentInSquad(req.params.id, req.body.context || {});
    if (!agent) return res.status(404).json({ error: "No available agent in squad" });
    res.json(agent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as squadsRouter };
