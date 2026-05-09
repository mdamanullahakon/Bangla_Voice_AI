import { query } from "../db.js";

export async function auditLog(tenantId, userId, action, resource, metadata = {}) {
  try {
    await query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, resource, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [tenantId, userId, action, resource, JSON.stringify(metadata)]
    );
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err.message);
  }
}

export async function fetchAuditLogs(tenantId, options = {}) {
  const { limit = 100, offset = 0, action, userId, resource } = options;

  let whereClauses = ["tenant_id = $1"];
  const params = [tenantId];
  let paramIndex = 2;

  if (action) {
    whereClauses.push(`action = $${paramIndex}`);
    params.push(action);
    paramIndex++;
  }
  if (userId) {
    whereClauses.push(`user_id = $${paramIndex}`);
    params.push(userId);
    paramIndex++;
  }
  if (resource) {
    whereClauses.push(`resource = $${paramIndex}`);
    params.push(resource);
    paramIndex++;
  }

  const where = whereClauses.join(" AND ");

  const result = await query(
    `SELECT * FROM audit_logs WHERE ${where} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...params, limit, offset]
  );

  return result.rows;
}
