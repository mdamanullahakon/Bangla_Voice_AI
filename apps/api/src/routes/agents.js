import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import {
  createAgent,
  deleteAgent,
  getAgentById,
  listAgents,
  updateAgent
} from "../repositories/agentsRepo.js";
import { getAgentTools, assignToolToAgent, removeToolFromAgent } from "../repositories/toolsRepo.js";
import { getAgentKnowledgeBases, assignKnowledgeBaseToAgent, removeKnowledgeBaseFromAgent } from "../repositories/knowledgeRepo.js";

export const agentsRouter = Router();

agentsRouter.use(authenticateRequest);

function validateCreatePayload(payload) {
  if (!payload || typeof payload !== "object") return "Invalid body.";
  if (!payload.name || typeof payload.name !== "string") {
    return "name is required.";
  }
  return null;
}

agentsRouter.get("/", requireScope("read"), async (req, res) => {
  const agents = await listAgents(req.tenant.id);
  res.json({ items: agents });
});

agentsRouter.get("/:id", requireScope("read"), async (req, res) => {
  const agent = await getAgentById(req.params.id, req.tenant.id);
  if (!agent) return res.status(404).json({ error: "Agent not found." });
  return res.json(agent);
});

agentsRouter.post("/", requireScope("write"), async (req, res) => {
  const validationError = validateCreatePayload(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  const newAgent = await createAgent({ ...req.body, tenantId: req.tenant.id });
  return res.status(201).json(newAgent);
});

agentsRouter.patch("/:id", requireScope("write"), async (req, res) => {
  const updated = await updateAgent(req.params.id, req.tenant.id, req.body || {});
  if (!updated) return res.status(404).json({ error: "Agent not found." });
  return res.json(updated);
});

agentsRouter.delete("/:id", requireScope("write"), async (req, res) => {
  const deleted = await deleteAgent(req.params.id, req.tenant.id);
  if (!deleted) return res.status(404).json({ error: "Agent not found." });
  return res.status(204).send();
});

agentsRouter.get("/:id/tools", requireScope("read"), async (req, res) => {
  const tools = await getAgentTools(req.params.id);
  res.json({ items: tools });
});

agentsRouter.post("/:id/tools", requireScope("write"), async (req, res) => {
  const { toolId } = req.body;
  if (!toolId) return res.status(400).json({ error: "toolId is required" });

  const assignment = await assignToolToAgent(req.params.id, toolId);
  res.status(201).json(assignment);
});

agentsRouter.delete("/:id/tools", requireScope("write"), async (req, res) => {
  const { toolId } = req.body;
  if (!toolId) return res.status(400).json({ error: "toolId is required" });

  const removed = await removeToolFromAgent(req.params.id, toolId);
  res.json({ removed });
});

agentsRouter.get("/:id/knowledge-bases", requireScope("read"), async (req, res) => {
  const kbs = await getAgentKnowledgeBases(req.params.id);
  res.json({ items: kbs });
});

agentsRouter.post("/:id/knowledge-bases", requireScope("write"), async (req, res) => {
  const { knowledgeBaseId } = req.body;
  if (!knowledgeBaseId) return res.status(400).json({ error: "knowledgeBaseId is required" });

  const assignment = await assignKnowledgeBaseToAgent(req.params.id, knowledgeBaseId);
  res.status(201).json(assignment);
});

agentsRouter.delete("/:id/knowledge-bases", requireScope("write"), async (req, res) => {
  const { knowledgeBaseId } = req.body;
  if (!knowledgeBaseId) return res.status(400).json({ error: "knowledgeBaseId is required" });

  const removed = await removeKnowledgeBaseFromAgent(req.params.id, knowledgeBaseId);
  res.json({ removed });
});
