import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { auditLog } from "../services/auditLog.js";
import {
  createSchema, listSchemas, getSchema, updateSchema, deleteSchema,
  createResult, listResults
} from "../repositories/structuredOutputRepo.js";
import { extractStructuredData, validateJsonSchema } from "../services/structuredOutput.js";
import logger from "../services/logger.js";

export const structuredOutputsRouter = Router();
structuredOutputsRouter.use(authenticateRequest);

structuredOutputsRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const { name, description, jsonSchema, llmProvider, llmModel, isDefault } = req.body;
    if (!name || !jsonSchema) {
      return res.status(400).json({ error: "name and jsonSchema are required" });
    }

    const validation = validateJsonSchema(jsonSchema);
    if (!validation.valid) {
      return res.status(400).json({ error: `Invalid schema: ${validation.error}` });
    }

    const schema = await createSchema({
      tenantId: req.tenant.id,
      name, description, jsonSchema, llmProvider, llmModel, isDefault
    });

    await auditLog(req.tenant.id, req.user?.id, "structured_output.create", `schema:${schema.id}`, { name });
    res.status(201).json(schema);
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Create schema failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to create schema." });
  }
});

structuredOutputsRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    const schemas = await listSchemas(req.tenant.id);
    res.json({ items: schemas });
  } catch (err) {
    logger.error({ msg: "[structuredOutput] List schemas failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to list schemas." });
  }
});

structuredOutputsRouter.get("/:id", requireScope("read"), async (req, res) => {
  try {
    const schema = await getSchema(req.params.id, req.tenant.id);
    if (!schema) return res.status(404).json({ error: "Schema not found" });
    res.json(schema);
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Get schema failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to get schema." });
  }
});

structuredOutputsRouter.patch("/:id", requireScope("write"), async (req, res) => {
  try {
    if (req.body.jsonSchema) {
      const validation = validateJsonSchema(req.body.jsonSchema);
      if (!validation.valid) {
        return res.status(400).json({ error: `Invalid schema: ${validation.error}` });
      }
    }
    const schema = await updateSchema(req.params.id, req.tenant.id, req.body);
    if (!schema) return res.status(404).json({ error: "Schema not found" });
    res.json(schema);
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Update schema failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to update schema." });
  }
});

structuredOutputsRouter.delete("/:id", requireScope("write"), async (req, res) => {
  try {
    const deleted = await deleteSchema(req.params.id, req.tenant.id);
    if (!deleted) return res.status(404).json({ error: "Schema not found" });
    res.status(204).send();
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Delete schema failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to delete schema." });
  }
});

structuredOutputsRouter.post("/:id/run", requireScope("write"), async (req, res) => {
  try {
    const schema = await getSchema(req.params.id, req.tenant.id);
    if (!schema) return res.status(404).json({ error: "Schema not found" });

    const { inputText, callId, systemPrompt, existingData, temperature, maxTokens, strict } = req.body;
    if (!inputText) return res.status(400).json({ error: "inputText is required" });

    const result = await extractStructuredData(schema.jsonSchema, inputText, {
      llmProvider: schema.llmProvider || undefined,
      llmModel: schema.llmModel || undefined,
      systemPrompt,
      existingData,
      temperature,
      maxTokens,
      strict
    });

    const saved = await createResult({
      tenantId: req.tenant.id,
      schemaId: schema.id,
      callId: callId || null,
      inputText,
      output: result.output,
      rawLlmResponse: result.rawResponse,
      status: "completed",
      processingTimeMs: result.processingTimeMs
    });

    res.json({
      id: saved.id,
      output: saved.output,
      processingTimeMs: saved.processingTimeMs,
      usage: result.usage,
      model: result.model
    });
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Run extraction failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: err.message });
  }
});

structuredOutputsRouter.post("/:id/preview", requireScope("write"), async (req, res) => {
  try {
    const schema = await getSchema(req.params.id, req.tenant.id);
    if (!schema) return res.status(404).json({ error: "Schema not found" });

    const { inputText, systemPrompt } = req.body;
    if (!inputText) return res.status(400).json({ error: "inputText is required" });

    const result = await extractStructuredData(schema.jsonSchema, inputText, {
      llmProvider: schema.llmProvider || undefined,
      llmModel: schema.llmModel || undefined,
      systemPrompt
    });

    res.json({
      output: result.output,
      processingTimeMs: result.processingTimeMs,
      usage: result.usage
    });
  } catch (err) {
    logger.error({ msg: "[structuredOutput] Preview failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: err.message });
  }
});

structuredOutputsRouter.get("/:id/results", requireScope("read"), async (req, res) => {
  try {
    const schema = await getSchema(req.params.id, req.tenant.id);
    if (!schema) return res.status(404).json({ error: "Schema not found" });

    const results = await listResults(req.params.id, req.tenant.id);
    res.json({ items: results });
  } catch (err) {
    logger.error({ msg: "[structuredOutput] List results failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to list results." });
  }
});
