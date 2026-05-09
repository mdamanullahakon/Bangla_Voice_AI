import { Router } from "express";
import { createABTest, getABTests, getABTest, startABTest, stopABTest, getABTestResults, assignVariant, deleteABTest } from "../services/abTesting.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authMiddleware);

router.post("/", requireRole("admin"), async (req, res) => {
  try {
    const test = await createABTest(req.user.tenantId, req.body);
    res.status(201).json(test);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/", requireRole("admin", "member"), async (req, res) => {
  try {
    const tests = await getABTests(req.user.tenantId);
    res.json(tests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", requireRole("admin", "member"), async (req, res) => {
  try {
    const test = await getABTest(req.user.tenantId, req.params.id);
    if (!test) return res.status(404).json({ error: "A/B test not found" });
    res.json(test);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id/results", requireRole("admin", "member"), async (req, res) => {
  try {
    const results = await getABTestResults(req.user.tenantId, req.params.id);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/start", requireRole("admin"), async (req, res) => {
  try {
    const test = await startABTest(req.user.tenantId, req.params.id);
    if (!test) return res.status(404).json({ error: "Test not found or not in draft state" });
    res.json(test);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/stop", requireRole("admin"), async (req, res) => {
  try {
    const test = await stopABTest(req.user.tenantId, req.params.id);
    if (!test) return res.status(404).json({ error: "Test not found or not running" });
    res.json(test);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/assign", authMiddleware, async (req, res) => {
  try {
    const variant = await assignVariant(req.params.id);
    if (!variant) return res.status(404).json({ error: "Test not found or not running" });
    res.json({ variant });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    await deleteABTest(req.user.tenantId, req.params.id);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as abTestingRouter };
