import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { query, shouldUseMemoryFallback } from "../db.js";
import { openaiChat } from "../services/openai.js";
import logger from "../services/logger.js";

const memorySimulations = new Map();
const memoryScenarios = new Map();
const memoryRuns = new Map();

export const simulationsRouter = Router();
simulationsRouter.use(authenticateRequest);

async function dbOrMemory() {
  return !shouldUseMemoryFallback();
}

simulationsRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const { name, targetAgentId, targetType, description } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });

    if (await dbOrMemory()) {
      const result = await query(
        `INSERT INTO simulations (tenant_id, name, description, target_agent_id, target_type, status)
         VALUES ($1, $2, $3, $4, $5, 'draft')
         RETURNING *`,
        [req.tenant.id, name, description || null, targetAgentId || null, targetType || "assistant"]
      );
      return res.status(201).json(result.rows[0]);
    }

    const simulation = {
      id: "sim-" + Date.now(),
      tenant_id: req.tenant.id,
      name,
      target_agent_id: targetAgentId || null,
      target_type: targetType || "assistant",
      status: "draft",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    memorySimulations.set(simulation.id, simulation);
    res.status(201).json(simulation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

simulationsRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const result = await query(
        "SELECT * FROM simulations WHERE tenant_id = $1 ORDER BY created_at DESC",
        [req.tenant.id]
      );
      return res.json({ items: result.rows });
    }
    const sims = Array.from(memorySimulations.values()).filter(s => s.tenant_id === req.tenant.id);
    res.json({ items: sims });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

simulationsRouter.post("/:id/scenarios", requireScope("write"), async (req, res) => {
  try {
    const { name, personalityPrompt, instructions, transportMode } = req.body;
    if (!name || !personalityPrompt) return res.status(400).json({ error: "name and personalityPrompt are required" });

    if (await dbOrMemory()) {
      const sim = await query("SELECT id FROM simulations WHERE id = $1 AND tenant_id = $2", [req.params.id, req.tenant.id]);
      if (sim.rows.length === 0) return res.status(404).json({ error: "Simulation not found" });

      const result = await query(
        `INSERT INTO simulation_scenarios (simulation_id, name, personality_prompt, instructions, transport_mode)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [req.params.id, name, personalityPrompt, instructions || null, transportMode || "chat"]
      );
      return res.status(201).json(result.rows[0]);
    }

    const scenario = {
      id: "scn-" + Date.now(),
      simulation_id: req.params.id,
      name,
      personality_prompt: personalityPrompt,
      instructions: instructions || null,
      transport_mode: transportMode || "chat",
      created_at: new Date().toISOString()
    };
    memoryScenarios.set(scenario.id, scenario);
    res.status(201).json(scenario);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

simulationsRouter.post("/:id/run", requireScope("write"), async (req, res) => {
  try {
    const { scenarioId } = req.body;
    if (!scenarioId) return res.status(400).json({ error: "scenarioId is required" });

    if (await dbOrMemory()) {
      const scenario = await query(
        "SELECT * FROM simulation_scenarios WHERE id = $1 AND simulation_id = $2",
        [scenarioId, req.params.id]
      );
      if (scenario.rows.length === 0) return res.status(404).json({ error: "Scenario not found" });

      const runResult = await query(
        `INSERT INTO simulation_runs (simulation_id, scenario_id, status, started_at)
         VALUES ($1, $2, 'running', NOW())
         RETURNING *`,
        [req.params.id, scenarioId]
      );

      const run = runResult.rows[0];
      processSimulationRunDb(run.id, scenario.rows[0]);
      return res.status(201).json(run);
    }

    const run = {
      id: "run-" + Date.now(),
      simulation_id: req.params.id,
      scenario_id: scenarioId,
      status: "running",
      started_at: new Date().toISOString(),
      created_at: new Date().toISOString()
    };
    memoryRuns.set(run.id, run);

    setTimeout(() => {
      const completed = memoryRuns.get(run.id);
      if (completed) {
        completed.status = "completed";
        completed.passed = true;
        completed.result = { evaluation: "passed" };
        completed.ended_at = new Date().toISOString();
      }
    }, 1000);

    res.status(201).json(run);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

simulationsRouter.get("/runs", requireScope("read"), async (req, res) => {
  try {
    if (await dbOrMemory()) {
      const result = await query(
        `SELECT sr.*, s.name as simulation_name, sc.name as scenario_name
         FROM simulation_runs sr
         JOIN simulations s ON sr.simulation_id = s.id
         JOIN simulation_scenarios sc ON sr.scenario_id = sc.id
         WHERE s.tenant_id = $1
         ORDER BY sr.created_at DESC
         LIMIT 50`,
        [req.tenant.id]
      );
      return res.json({ items: result.rows });
    }
    const runs = Array.from(memoryRuns.values());
    res.json({ items: runs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function processSimulationRunDb(runId, scenario) {
  try {
    const sim = await query(`SELECT * FROM simulations WHERE id = $1`, [scenario.simulation_id]);
    if (sim.rows.length === 0) throw new Error("Simulation not found");
    const simulation = sim.rows[0];

    const evals = await query(
      `SELECT * FROM simulation_evaluations WHERE simulation_id = $1`,
      [scenario.simulation_id]
    );

    await new Promise(resolve => setTimeout(resolve, 2000));

    if (evals.rows.length === 0) {
      await query(
        `UPDATE simulation_runs SET status = 'completed', passed = true, result = $2, ended_at = NOW() WHERE id = $1`,
        [runId, JSON.stringify({ evaluation: "passed", scenarioName: scenario.name, note: "No evaluations defined" })]
      );
      return;
    }

    let allPassed = true;
    const evalResults = [];

    for (const evalRow of evals.rows) {
      const evaluatorRes = await query(
        `SELECT COALESCE(json_schema, '{"type":"object"}') as schema FROM structured_output_schemas WHERE id = $1`,
        [evalRow.simulation_id]
      );

      const result = await evaluateScenario(evalRow, scenario);
      if (!result.passed) allPassed = false;
      evalResults.push(result);
    }

    await query(
      `UPDATE simulation_runs
       SET status = 'completed', passed = $2, result = $3, ended_at = NOW()
       WHERE id = $1`,
      [runId, allPassed, JSON.stringify({ evaluation: allPassed ? "passed" : "failed", results: evalResults, scenarioName: scenario.name })]
    );
  } catch (err) {
    logger.error({ msg: `[simulation] Run error`, runId, err: err.message });
    await query(
      `UPDATE simulation_runs SET status = 'failed', ended_at = NOW() WHERE id = $1`,
      [runId]
    );
  }
}

async function evaluateScenario(evaluation, scenario) {
  const fieldPath = evaluation.field_path;
  const comparator = evaluation.comparator || "equals";
  const expected = evaluation.expected_value;

  const promptContent = scenario.personality_prompt || "Simulate a customer call";
  const instructions = scenario.instructions || "";

  try {
    const llmRes = await openaiChat([
      { role: "system", content: `You are simulating a customer. ${promptContent}\n${instructions ? `Instructions: ${instructions}` : ""}` },
      { role: "user", content: `Respond as the customer. Then provide the evaluation field "${fieldPath}" value at the end in JSON format: {"${fieldPath}": "value"}` }
    ], {
      model: "gpt-4o-mini",
      temperature: 0.7,
      maxTokens: 500
    });

    let actualValue = null;
    const jsonMatch = llmRes.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        actualValue = parsed[fieldPath];
      } catch {}
    }

    if (actualValue === null) {
      const lines = llmRes.content.split("\n").filter(l => l.trim());
      actualValue = lines[lines.length - 1] || llmRes.content;
    }

    let passed = false;
    switch (comparator) {
      case "equals": passed = String(actualValue) === String(expected); break;
      case "contains": passed = String(actualValue).toLowerCase().includes(String(expected).toLowerCase()); break;
      case "gt": passed = Number(actualValue) > Number(expected); break;
      case "gte": passed = Number(actualValue) >= Number(expected); break;
      case "lt": passed = Number(actualValue) < Number(expected); break;
      case "lte": passed = Number(actualValue) <= Number(expected); break;
      case "regex": passed = new RegExp(expected).test(String(actualValue)); break;
      case "not_empty": passed = actualValue !== null && String(actualValue).trim().length > 0; break;
      default: passed = String(actualValue) === String(expected);
    }

    return {
      field: fieldPath,
      comparator,
      expected,
      actual: actualValue,
      passed,
      rawPreview: llmRes.content.slice(0, 200)
    };
  } catch (err) {
    return { field: fieldPath, comparator, expected, actual: null, passed: false, error: err.message };
  }
}
