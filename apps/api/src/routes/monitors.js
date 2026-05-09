import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { query, shouldUseMemoryFallback } from "../db.js";
import logger from "../services/logger.js";

const memoryMonitors = new Map();
const memoryNotifiers = new Map();
const memoryIssues = new Map();

export const monitorsRouter = Router();
monitorsRouter.use(authenticateRequest);

async function dbOrMemory() {
  return !shouldUseMemoryFallback();
}

monitorsRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const { name, description, category, targets } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });

    if (await dbOrMemory()) {
      const result = await query(
        `INSERT INTO monitors (tenant_id, name, description, category, targets)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [req.tenant.id, name, description || null, category || "technical", JSON.stringify(targets || [])]
      );
      return res.status(201).json(result.rows[0]);
    }

    const monitor = {
      id: "mon-" + Date.now(),
      tenant_id: req.tenant.id,
      name,
      description: description || null,
      category: category || "technical",
      targets: targets || [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    memoryMonitors.set(monitor.id, monitor);
    res.status(201).json(monitor);
  } catch (err) {
    logger.error({ msg: "Monitor create error", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: err.message });
  }
});

monitorsRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const result = await query(
        "SELECT * FROM monitors WHERE tenant_id = $1 ORDER BY created_at DESC",
        [req.tenant.id]
      );
      return res.json({ items: result.rows });
    }
    const monitors = Array.from(memoryMonitors.values()).filter(m => m.tenant_id === req.tenant.id);
    res.json({ items: monitors });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

monitorsRouter.post("/notifiers", requireScope("write"), async (req, res) => {
  try {
    const { name, type, config } = req.body;
    if (!name || !type) return res.status(400).json({ error: "name and type are required" });

    if (await dbOrMemory()) {
      const result = await query(
        `INSERT INTO notifiers (tenant_id, name, type, config)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [req.tenant.id, name, type, JSON.stringify(config || {})]
      );
      return res.status(201).json(result.rows[0]);
    }

    const notifier = {
      id: "not-" + Date.now(),
      tenant_id: req.tenant.id,
      name, type,
      config: config || {},
      created_at: new Date().toISOString()
    };
    memoryNotifiers.set(notifier.id, notifier);
    res.status(201).json(notifier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

monitorsRouter.get("/notifiers", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const result = await query(
        "SELECT * FROM notifiers WHERE tenant_id = $1 ORDER BY created_at DESC",
        [req.tenant.id]
      );
      return res.json({ items: result.rows });
    }
    const notifiers = Array.from(memoryNotifiers.values()).filter(n => n.tenant_id === req.tenant.id);
    res.json({ items: notifiers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

monitorsRouter.get("/issues", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const result = await query(
        "SELECT * FROM issues WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100",
        [req.tenant.id]
      );
      return res.json({ items: result.rows });
    }
    const issues = Array.from(memoryIssues.values()).filter(i => i.tenant_id === req.tenant.id);
    res.json({ items: issues });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

monitorsRouter.get("/metrics", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const [monitorsResult, issuesResult, openResult] = await Promise.all([
        query("SELECT COUNT(*) FROM monitors WHERE tenant_id = $1", [req.tenant.id]),
        query("SELECT COUNT(*) FROM issues WHERE tenant_id = $1", [req.tenant.id]),
        query("SELECT COUNT(*) FROM issues WHERE tenant_id = $1 AND status = 'new'", [req.tenant.id])
      ]);
      return res.json({
        totalMonitors: parseInt(monitorsResult.rows[0].count),
        totalIssues: parseInt(issuesResult.rows[0].count),
        openIssues: parseInt(openResult.rows[0].count),
        health: parseInt(openResult.rows[0].count) === 0 ? "healthy" : "warning"
      });
    }
    const monitors = Array.from(memoryMonitors.values()).filter(m => m.tenant_id === req.tenant.id);
    const issues = Array.from(memoryIssues.values()).filter(i => i.tenant_id === req.tenant.id);
    const openIssues = issues.filter(i => i.status === "new");
    res.json({
      totalMonitors: monitors.length,
      totalIssues: issues.length,
      openIssues: openIssues.length,
      health: openIssues.length === 0 ? "healthy" : "warning"
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
