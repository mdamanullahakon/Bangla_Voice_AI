import { Router } from "express";
import { query, shouldUseMemoryFallback } from "../db.js";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";

const router = Router();

router.use(authenticateRequest);

router.get("/timeseries", async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const daysNum = Math.min(parseInt(days) || 7, 90);

    if (shouldUseMemoryFallback()) {
      const callsByDay = {};
      for (let i = daysNum - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().split("T")[0];
        callsByDay[key] = { date: key, total: 0, completed: 0, failed: 0, no_answer: 0, avg_duration: 0, cost: 0 };
      }
      return res.json({ timeseries: Object.values(callsByDay), statusDistribution: [], days: daysNum });
    }

    const tenantId = req.tenant?.id || req.user?.tenantId;

    const callsResult = await query(
      `SELECT
        DATE_TRUNC('day', created_at)::date as date,
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'completed') as completed,
        COUNT(*) FILTER (WHERE status = 'failed') as failed,
        COUNT(*) FILTER (WHERE status = 'no-answer') as no_answer,
        COALESCE(AVG(duration_seconds) FILTER (WHERE status = 'completed'), 0)::int as avg_duration,
        COALESCE(SUM(duration_seconds) FILTER (WHERE status = 'completed'), 0)::int as total_duration
       FROM calls
       WHERE tenant_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
       GROUP BY DATE_TRUNC('day', created_at)::date
       ORDER BY date`,
      [tenantId, daysNum]
    );

    const costResult = await query(
      `SELECT
        DATE_TRUNC('day', created_at)::date as date,
        COALESCE(SUM(cost), 0)::numeric(10,4) as total_cost
       FROM calls
       WHERE tenant_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
       GROUP BY DATE_TRUNC('day', created_at)::date
       ORDER BY date`,
      [tenantId, daysNum]
    );

    const statusResult = await query(
      `SELECT status, COUNT(*) as count
       FROM calls
       WHERE tenant_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
       GROUP BY status`,
      [tenantId, daysNum]
    );

    const callsByDay = {};
    for (let i = daysNum - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split("T")[0];
      callsByDay[key] = { date: key, total: 0, completed: 0, failed: 0, no_answer: 0, avg_duration: 0, cost: 0 };
    }

    const costByDay = {};
    for (const row of costResult.rows) {
      const key = row.date instanceof Date ? row.date.toISOString().split("T")[0] : row.date;
      costByDay[key] = parseFloat(row.total_cost) || 0;
    }

    for (const row of callsResult.rows) {
      const key = row.date instanceof Date ? row.date.toISOString().split("T")[0] : row.date;
      if (callsByDay[key]) {
        callsByDay[key] = {
          date: key,
          total: parseInt(row.total),
          completed: parseInt(row.completed),
          failed: parseInt(row.failed),
          no_answer: parseInt(row.no_answer),
          avg_duration: parseInt(row.avg_duration),
          cost: costByDay[key] || 0
        };
      }
    }

    const timeseries = Object.values(callsByDay);

    const statusDistribution = statusResult.rows.map(r => ({
      status: r.status,
      count: parseInt(r.count)
    }));

    res.json({ timeseries, statusDistribution, days: daysNum });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/summary", async (req, res) => {
  try {
    if (shouldUseMemoryFallback()) {
      return res.json({
        totalCalls: 0, completed: 0, failed: 0, inProgress: 0, noAnswer: 0,
        successRate: 0, avgDuration: 0, totalDuration: 0
      });
    }

    const tenantId = req.tenant?.id || req.user?.tenantId;

    const result = await query(
      `SELECT
        COUNT(*) as total_calls,
        COUNT(*) FILTER (WHERE status = 'completed') as completed,
        COUNT(*) FILTER (WHERE status = 'failed') as failed,
        COUNT(*) FILTER (WHERE status = 'in_progress') as in_progress,
        COUNT(*) FILTER (WHERE status = 'no-answer') as no_answer,
        COALESCE(AVG(duration_seconds) FILTER (WHERE status = 'completed'), 0)::int as avg_duration,
        COALESCE(SUM(duration_seconds) FILTER (WHERE status = 'completed'), 0)::int as total_duration,
        COALESCE(AVG(COALESCE(LENGTH(transcript), 0)), 0)::int as avg_turns
       FROM calls WHERE tenant_id = $1`,
      [tenantId]
    );

    const row = result.rows[0];

    res.json({
      totalCalls: parseInt(row.total_calls),
      completed: parseInt(row.completed),
      failed: parseInt(row.failed),
      inProgress: parseInt(row.in_progress),
      noAnswer: parseInt(row.no_answer),
      successRate: row.total_calls > 0 ? (parseInt(row.completed) / parseInt(row.total_calls) * 100).toFixed(1) : 0,
      avgDuration: parseInt(row.avg_duration),
      totalDuration: parseInt(row.total_duration)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export { router as analyticsRouter };
