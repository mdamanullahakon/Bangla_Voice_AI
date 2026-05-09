import { query } from "../db.js";

export async function createABTest(tenantId, data) {
  const result = await query(
    `INSERT INTO ab_tests (tenant_id, name, description, status, variant_a, variant_b, traffic_split)
     VALUES ($1, $2, $3, 'draft', $4, $5, $6)
     RETURNING *`,
    [tenantId, data.name, data.description || "", JSON.stringify(data.variantA), JSON.stringify(data.variantB), data.trafficSplit || 0.5]
  );

  return result.rows[0];
}

export async function getABTests(tenantId) {
  const result = await query(
    `SELECT a.*, 
     COUNT(CASE WHEN c.variant = 'a' THEN 1 END) as variant_a_calls,
     COUNT(CASE WHEN c.variant = 'b' THEN 1 END) as variant_b_calls,
     AVG(CASE WHEN c.variant = 'a' THEN c.duration_seconds END) as variant_a_avg_duration,
     AVG(CASE WHEN c.variant = 'b' THEN c.duration_seconds END) as variant_b_avg_duration,
     AVG(CASE WHEN c.variant = 'a' THEN c.cost END) as variant_a_avg_cost,
     AVG(CASE WHEN c.variant = 'b' THEN c.cost END) as variant_b_avg_cost
     FROM ab_tests a
     LEFT JOIN calls c ON c.ab_test_id = a.id
     WHERE a.tenant_id = $1
     GROUP BY a.id
     ORDER BY a.created_at DESC`,
    [tenantId]
  );

  return result.rows;
}

export async function getABTest(tenantId, testId) {
  const result = await query(
    "SELECT * FROM ab_tests WHERE id = $1 AND tenant_id = $2",
    [testId, tenantId]
  );

  return result.rows[0] || null;
}

export async function startABTest(tenantId, testId) {
  const result = await query(
    `UPDATE ab_tests SET status = 'running', started_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND tenant_id = $2 AND status = 'draft'
     RETURNING *`,
    [testId, tenantId]
  );

  return result.rows[0];
}

export async function stopABTest(tenantId, testId) {
  const result = await query(
    `UPDATE ab_tests SET status = 'completed', ended_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND tenant_id = $2 AND status = 'running'
     RETURNING *`,
    [testId, tenantId]
  );

  return result.rows[0];
}

export async function getABTestResults(tenantId, testId) {
  const result = await query(
    `SELECT 
     variant,
     COUNT(*) as total_calls,
     AVG(duration_seconds) as avg_duration,
     AVG(cost) as avg_cost,
     AVG(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completion_rate,
     MIN(duration_seconds) as min_duration,
     MAX(duration_seconds) as max_duration
     FROM calls
     WHERE ab_test_id = $1
     GROUP BY variant`,
    [testId]
  );

  return result.rows;
}

export async function assignVariant(testId) {
  const testResult = await query("SELECT * FROM ab_tests WHERE id = $1 AND status = 'running'", [testId]);
  const test = testResult.rows[0];

  if (!test) return null;

  const trafficSplit = parseFloat(test.traffic_split) || 0.5;
  const random = Math.random();

  return random < trafficSplit ? "a" : "b";
}

export async function deleteABTest(tenantId, testId) {
  await query("DELETE FROM ab_tests WHERE id = $1 AND tenant_id = $2", [testId, tenantId]);
}
