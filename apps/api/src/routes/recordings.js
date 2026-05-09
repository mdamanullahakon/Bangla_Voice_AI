import { Router } from "express";
import { uploadRecording, getSignedUrl, deleteRecording, listRecordings } from "../services/s3Storage.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { query } from "../db.js";

const router = Router();

router.use(authMiddleware);

router.post("/:callId", requireRole("admin", "member"), async (req, res) => {
  try {
    const { audioBase64, format, contentType, duration } = req.body;

    if (!audioBase64) {
      return res.status(400).json({ error: "audioBase64 is required" });
    }

    const audioBuffer = Buffer.from(audioBase64, "base64");
    const { key, url } = await uploadRecording(audioBuffer, req.params.callId, { format, contentType, duration });

    await query(
      `INSERT INTO recordings (call_id, tenant_id, storage_key, storage_provider, duration_seconds, file_size_bytes)
       VALUES ($1, $2, 's3', $3, $4, $5)
       RETURNING *`,
      [req.params.callId, req.user.tenantId, key, duration || 0, audioBuffer.length]
    );

    res.status(201).json({ key, url, size: audioBuffer.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:callId", requireRole("admin", "member"), async (req, res) => {
  try {
    const callCheck = await query(
      "SELECT id FROM calls WHERE id = $1 AND tenant_id = $2",
      [req.params.callId, req.user.tenantId]
    );
    if (callCheck.rows.length === 0) {
      return res.status(404).json({ error: "Call not found" });
    }

    const recordings = await listRecordings(req.params.callId);

    const withSignedUrls = await Promise.all(
      recordings.map(async (rec) => ({
        ...rec,
        signedUrl: await getSignedUrl(rec.key, 3600)
      }))
    );

    res.json(withSignedUrls);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:callId/playback", requireRole("admin", "member"), async (req, res) => {
  try {
    const callCheck = await query(
      "SELECT id FROM calls WHERE id = $1 AND tenant_id = $2",
      [req.params.callId, req.user.tenantId]
    );
    if (callCheck.rows.length === 0) {
      return res.status(404).json({ error: "Call not found" });
    }

    const recordings = await listRecordings(req.params.callId);

    if (recordings.length === 0) {
      return res.status(404).json({ error: "No recordings found for this call" });
    }

    const signedUrl = await getSignedUrl(recordings[0].key, 3600);
    res.json({ signedUrl, recording: recordings[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    const result = await query("SELECT storage_key FROM recordings WHERE id = $1 AND tenant_id = $2", [req.params.id, req.user.tenantId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Recording not found" });
    }

    await deleteRecording(result.rows[0].storage_key);
    await query("DELETE FROM recordings WHERE id = $1 AND tenant_id = $2", [req.params.id, req.user.tenantId]);

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as recordingsRouter };
