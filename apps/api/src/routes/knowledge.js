import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import {
  createKnowledgeBase,
  getKnowledgeBase,
  listKnowledgeBases,
  updateKnowledgeBase,
  deleteKnowledgeBase,
  addKnowledgeFile,
  getKnowledgeFiles,
  updateFileStatus,
  assignKnowledgeBaseToAgent,
  removeKnowledgeBaseFromAgent,
  getAgentKnowledgeBases,
  searchKnowledge
} from "../repositories/knowledgeRepo.js";

export const knowledgeRouter = Router();
knowledgeRouter.use(authenticateRequest);

knowledgeRouter.post("/bases", requireScope("write"), async (req, res) => {
  const { name, description, provider, config } = req.body;
  if (!name) return res.status(400).json({ error: "name is required" });

  const kb = await createKnowledgeBase({
    tenantId: req.tenant.id,
    name,
    description,
    provider: provider || "local",
    config: config || {}
  });

  res.status(201).json(kb);
});

knowledgeRouter.get("/bases", requireScope("read"), async (req, res) => {
  const kbs = await listKnowledgeBases(req.tenant.id);
  res.json({ items: kbs });
});

knowledgeRouter.get("/bases/:id", requireScope("read"), async (req, res) => {
  const kb = await getKnowledgeBase(req.params.id, req.tenant.id);
  if (!kb) return res.status(404).json({ error: "Knowledge base not found" });
  res.json(kb);
});

knowledgeRouter.patch("/bases/:id", requireScope("write"), async (req, res) => {
  const kb = await updateKnowledgeBase(req.params.id, req.tenant.id, req.body);
  if (!kb) return res.status(404).json({ error: "Knowledge base not found" });
  res.json(kb);
});

knowledgeRouter.delete("/bases/:id", requireScope("write"), async (req, res) => {
  const deleted = await deleteKnowledgeBase(req.params.id, req.tenant.id);
  if (!deleted) return res.status(404).json({ error: "Knowledge base not found" });
  res.status(204).send();
});

knowledgeRouter.post("/bases/:id/files", requireScope("write"), async (req, res) => {
  const { filename, contentType, storageKey } = req.body;
  if (!filename || !storageKey) {
    return res.status(400).json({ error: "filename and storageKey are required" });
  }

  const file = await addKnowledgeFile({
    knowledgeBaseId: req.params.id,
    filename,
    contentType,
    storageKey
  });

  res.status(201).json(file);
});

knowledgeRouter.get("/bases/:id/files", requireScope("read"), async (req, res) => {
  const files = await getKnowledgeFiles(req.params.id);
  res.json({ items: files });
});

knowledgeRouter.post("/bases/:id/search", requireScope("read"), async (req, res) => {
  const { query: searchQuery, limit = 5 } = req.body;
  if (!searchQuery) return res.status(400).json({ error: "query is required" });

  const results = await searchKnowledge(req.params.id, searchQuery, limit);
  res.json({ items: results });
});

knowledgeRouter.post("/agents/:agentId/assign", requireScope("write"), async (req, res) => {
  const { knowledgeBaseId } = req.body;
  if (!knowledgeBaseId) return res.status(400).json({ error: "knowledgeBaseId is required" });

  const kb = await getKnowledgeBase(knowledgeBaseId, req.tenant.id);
  if (!kb) return res.status(404).json({ error: "Knowledge base not found" });

  const assignment = await assignKnowledgeBaseToAgent(req.params.agentId, knowledgeBaseId);
  res.status(201).json(assignment);
});

knowledgeRouter.delete("/agents/:agentId/remove", requireScope("write"), async (req, res) => {
  const { knowledgeBaseId } = req.body;
  if (!knowledgeBaseId) return res.status(400).json({ error: "knowledgeBaseId is required" });

  const removed = await removeKnowledgeBaseFromAgent(req.params.agentId, knowledgeBaseId);
  res.json({ removed });
});

knowledgeRouter.get("/agents/:agentId", requireScope("read"), async (req, res) => {
  const kbs = await getAgentKnowledgeBases(req.params.agentId);
  res.json({ items: kbs });
});
