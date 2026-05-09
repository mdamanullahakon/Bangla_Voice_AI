import { openaiChat } from "./openai.js";
import { query, shouldUseMemoryFallback } from "../db.js";
import logger from "./logger.js";

const SUMMARY_SCHEMA = {
  name: "call_summary",
  schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "2-3 sentence summary of the call" },
      outcome: { type: "string", enum: ["resolved", "unresolved", "follow-up-needed", "not-interested"], description: "Call outcome" },
      actionItems: { type: "array", items: { type: "string" }, description: "Action items from the call" },
      sentiment: { type: "string", enum: ["positive", "neutral", "negative"], description: "Overall customer sentiment" },
      sentimentScore: { type: "integer", description: "Sentiment score 1-10", minimum: 1, maximum: 10 },
      urgency: { type: "string", enum: ["low", "medium", "high", "critical"], description: "Urgency level" },
      category: { type: "string", description: "Call category (e.g. support, sales, billing)" },
      keywords: { type: "array", items: { type: "string" }, description: "Key topics discussed" }
    },
    required: ["summary", "outcome", "sentiment", "urgency"]
  }
};

export async function generateCallSummary(transcript, callData = {}) {
  const systemPrompt = "You are a call analysis assistant. Generate a structured summary of the call transcript. Be concise and objective.";

  const contextParts = [];
  if (callData.direction) contextParts.push(`Direction: ${callData.direction}`);
  if (callData.durationSeconds) contextParts.push(`Duration: ${callData.durationSeconds}s`);
  if (callData.status) contextParts.push(`Status: ${callData.status}`);
  const contextStr = contextParts.length > 0 ? `\nCall context: ${contextParts.join(", ")}` : "";

  const inputText = `Transcript:\n${transcript}${contextStr}`;

  try {
    const result = await openaiChat([
      { role: "system", content: systemPrompt },
      { role: "user", content: inputText }
    ], {
      model: process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini",
      temperature: 0.1,
      maxTokens: 1000,
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: "call_summary",
          strict: true,
          schema: SUMMARY_SCHEMA.schema
        }
      }
    });

    let parsed;
    try { parsed = JSON.parse(result.content); }
    catch { parsed = { summary: result.content, outcome: "unresolved", sentiment: "neutral", urgency: "low" }; }

    return parsed;
  } catch (err) {
    logger.error(`[summarization] Error: ${err.message}`);
    return { summary: "", outcome: "unresolved", sentiment: "neutral", urgency: "low", actionItems: [] };
  }
}

export async function saveCallSummary(callId, summary, sentiment = null) {
  if (shouldUseMemoryFallback()) return summary;

  try {
    const fields = ["summary = $2", "updated_at = NOW()"];
    const values = [callId, summary.summary || ""];
    let idx = 3;

    if (sentiment) {
      fields.push(`sentiment_score = $${idx++}`);
      values.push(sentiment.score);
      fields.push(`sentiment_label = $${idx++}`);
      values.push(sentiment.label);
    } else if (summary.sentimentScore) {
      fields.push(`sentiment_score = $${idx++}`);
      values.push(summary.sentimentScore);
      fields.push(`sentiment_label = $${idx++}`);
      values.push(summary.sentiment);
    }

    await query(
      `UPDATE calls SET ${fields.join(", ")} WHERE id = $1`,
      values
    );

    await query(
      `INSERT INTO call_audit_logs (call_id, tenant_id, event_type, metadata)
       SELECT $1, tenant_id, 'call.summary_generated', $2 FROM calls WHERE id = $1`,
      [callId, JSON.stringify({ summaryLength: summary.summary?.length || 0, outcome: summary.outcome })]
    );
  } catch (err) {
    logger.error(`[summarization] Save summary error: ${err.message}`);
  }

  return summary;
}
