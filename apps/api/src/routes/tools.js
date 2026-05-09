import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import {
  createTool,
  getTool,
  listTools,
  updateTool,
  deleteTool,
  assignToolToAgent,
  removeToolFromAgent,
  getAgentTools
} from "../repositories/toolsRepo.js";

export const toolsRouter = Router();
toolsRouter.use(authenticateRequest);

toolsRouter.post("/", requireScope("write"), async (req, res) => {
  const { name, type, description, config, isDefault } = req.body;
  if (!name || !type) {
    return res.status(400).json({ error: "name and type are required" });
  }

  const tool = await createTool({
    tenantId: req.tenant.id,
    name,
    type,
    description,
    config,
    isDefault: isDefault || false
  });

  res.status(201).json(tool);
});

toolsRouter.get("/", requireScope("read"), async (req, res) => {
  const type = req.query.type || null;
  const tools = await listTools(req.tenant.id, type);
  res.json({ items: tools });
});

toolsRouter.get("/:id", requireScope("read"), async (req, res) => {
  const tool = await getTool(req.params.id, req.tenant.id);
  if (!tool) return res.status(404).json({ error: "Tool not found" });
  res.json(tool);
});

toolsRouter.patch("/:id", requireScope("write"), async (req, res) => {
  const tool = await updateTool(req.params.id, req.tenant.id, req.body);
  if (!tool) return res.status(404).json({ error: "Tool not found" });
  res.json(tool);
});

toolsRouter.delete("/:id", requireScope("write"), async (req, res) => {
  const deleted = await deleteTool(req.params.id, req.tenant.id);
  if (!deleted) return res.status(404).json({ error: "Tool not found" });
  res.status(204).send();
});

toolsRouter.post("/agents/:agentId/assign", requireScope("write"), async (req, res) => {
  const { toolId } = req.body;
  if (!toolId) return res.status(400).json({ error: "toolId is required" });

  const tool = await getTool(toolId, req.tenant.id);
  if (!tool) return res.status(404).json({ error: "Tool not found" });

  const assignment = await assignToolToAgent(req.params.agentId, toolId);
  res.status(201).json(assignment);
});

toolsRouter.delete("/agents/:agentId/remove", requireScope("write"), async (req, res) => {
  const { toolId } = req.body;
  if (!toolId) return res.status(400).json({ error: "toolId is required" });

  const removed = await removeToolFromAgent(req.params.agentId, toolId);
  res.json({ removed });
});

toolsRouter.get("/agents/:agentId", requireScope("read"), async (req, res) => {
  const tools = await getAgentTools(req.params.agentId);
  res.json({ items: tools });
});
