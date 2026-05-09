import { query, shouldUseMemoryFallback } from "../db.js";

const inMemoryUsage = [];

function getCurrentPeriodMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function recordUsage(tenantId, callId, usageType, units, cost = 0) {
  const periodMonth = getCurrentPeriodMonth();
  const record = { tenantId, callId, usageType, units, cost, periodMonth };

  if (shouldUseMemoryFallback()) {
    inMemoryUsage.push(record);
    return record;
  }

  try {
    const result = await query(
      `insert into usage_metering (tenant_id, call_id, usage_type, units, cost, period_month)
       values ($1, $2, $3, $4, $5, $6)
       returning id`,
      [tenantId, callId, usageType, units, cost, periodMonth]
    );
    return result.rows[0];
  } catch (err) {
    console.error(`Failed to record usage: ${err.message}`);
    inMemoryUsage.push(record);
    return record;
  }
}

export async function getUsageSummary(tenantId, periodMonth = null) {
  if (shouldUseMemoryFallback()) {
    const filtered = periodMonth
      ? inMemoryUsage.filter(u => u.tenantId === tenantId && u.periodMonth === periodMonth)
      : inMemoryUsage.filter(u => u.tenantId === tenantId);

    const summary = {
      totalCost: 0,
      totalMinutes: 0,
      breakdown: { telephony_minutes: 0, stt_characters: 0, llm_tokens: 0, tts_characters: 0 }
    };

    filtered.forEach(u => {
      summary.totalCost += u.cost || 0;
      if (summary.breakdown.hasOwnProperty(u.usageType)) {
        summary.breakdown[u.usageType] += u.units || 0;
      }
      if (u.usageType === "telephony_minutes") summary.totalMinutes += u.units || 0;
    });

    return { summary, details: filtered.slice(-50) };
  }

  try {
    const whereClauses = ["tenant_id = $1"];
    const params = [tenantId];
    let paramIndex = 2;

    if (periodMonth) {
      whereClauses.push(`period_month = $${paramIndex++}`);
      params.push(periodMonth);
    }

    const whereClause = whereClauses.join(" and ");

    const summaryResult = await query(
      `select
         sum(cost) as total_cost,
         sum(units) filter (where usage_type = 'telephony_minutes') as total_minutes,
         sum(units) filter (where usage_type = 'stt_characters') as stt_chars,
         sum(units) filter (where usage_type = 'llm_tokens') as llm_tokens,
         sum(units) filter (where usage_type = 'tts_characters') as tts_chars
       from usage_metering
       where ${whereClause}`,
      params
    );

    const detailsResult = await query(
      `select id, call_id, usage_type, units, cost, period_month, created_at
       from usage_metering
       where ${whereClause}
       order by created_at desc
       limit 50`,
      params
    );

    const row = summaryResult.rows[0];
    return {
      summary: {
        totalCost: parseFloat(row.total_cost || 0),
        totalMinutes: parseFloat(row.total_minutes || 0),
        breakdown: {
          telephony_minutes: parseFloat(row.total_minutes || 0),
          stt_characters: parseFloat(row.stt_chars || 0),
          llm_tokens: parseFloat(row.llm_tokens || 0),
          tts_characters: parseFloat(row.tts_chars || 0)
        }
      },
      details: detailsResult.rows
    };
  } catch (err) {
    console.error(`Usage summary query failed: ${err.message}`);
    return { summary: { totalCost: 0, totalMinutes: 0, breakdown: {} }, details: [] };
  }
}
