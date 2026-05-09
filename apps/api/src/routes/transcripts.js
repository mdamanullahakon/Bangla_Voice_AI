import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { listTranscriptsByCallId, listAllTranscripts, updateTranscriptQA, getTranscriptById } from "../repositories/transcriptsRepo.js";
import { listCalls } from "../repositories/callsRepo.js";

export const transcriptsRouter = Router();

transcriptsRouter.use(authenticateRequest);

transcriptsRouter.get("/", requireScope("read"), async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const offset = Number(req.query.offset || 0);
  const items = await listAllTranscripts(req.tenant.id, limit, offset);
  return res.json({ items });
});

transcriptsRouter.get("/export", requireScope("read"), async (req, res) => {
  const format = req.query.format || "json";
  const limit = Math.min(Number(req.query.limit || 1000), 5000);
  const items = await listAllTranscripts(req.tenant.id, limit, 0);

  if (format === "csv") {
    const header = "id,call_id,speaker,content,language,created_at,quality_score,flagged_reason\n";
    const rows = items.map(t => {
      const content = (t.content || "").replace(/"/g, '""').replace(/\n/g, " ");
      return `${t.id},${t.callId},${t.speaker},"${content}",${t.language},${t.createdAt},${t.qualityScore || ""},"${t.flaggedReason || ""}"`;
    }).join("\n");

    res.set("Content-Type", "text/csv");
    res.set("Content-Disposition", "attachment; filename=transcripts.csv");
    return res.send(header + rows);
  }

  return res.json({ items });
});

transcriptsRouter.get("/:id", requireScope("read"), async (req, res) => {
  const transcript = await getTranscriptById(req.params.id, req.tenant.id);
  if (!transcript) return res.status(404).json({ error: "Transcript not found." });
  return res.json(transcript);
});

transcriptsRouter.patch("/:id/qa", requireScope("write"), async (req, res) => {
  const updated = await updateTranscriptQA(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Transcript not found." });
  return res.json(updated);
});
