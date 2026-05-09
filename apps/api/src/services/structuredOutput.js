import { openaiChat } from "./openai.js";
import logger from "./logger.js";

export async function extractStructuredData(schema, inputText, options = {}) {
  const provider = options.llmProvider || "openai";
  const model = options.llmModel || process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini";

  if (provider !== "openai") {
    throw new Error(`Provider ${provider} not yet supported for structured outputs`);
  }

  if (!schema || !schema.name) {
    throw new Error("JSON schema must have a name");
  }

  const jsonSchema = schema.schema || schema;
  const schemaName = schema.name.replace(/[^a-zA-Z0-9_-]/g, "_");

  const systemMessage = options.systemPrompt ||
    `You are a data extraction assistant. Extract the requested information from the provided text according to the JSON schema. Return ONLY valid JSON matching the schema. Do not include any other text or explanation.`;

  const userMessage = schema.prompt
    ? `${schema.prompt}\n\nText to analyze:\n${inputText}`
    : `Extract structured data from the following text according to the provided schema:\n\n${inputText}`;

  const messages = [
    { role: "system", content: systemMessage },
    { role: "user", content: userMessage }
  ];

  if (options.existingData) {
    messages.push({
      role: "assistant",
      content: `Here is my previous extraction attempt: ${JSON.stringify(options.existingData)}`
    });
    messages.push({
      role: "user",
      content: "Please refine this extraction based on new information."
    });
  }

  const startTime = Date.now();

  try {
    const result = await openaiChat(messages, {
      model,
      temperature: options.temperature ?? 0.1,
      maxTokens: options.maxTokens || 2000,
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: schemaName,
          strict: options.strict !== false,
          schema: jsonSchema
        }
      }
    });

    const processingTime = Date.now() - startTime;
    let parsed;

    try {
      parsed = JSON.parse(result.content);
    } catch {
      const jsonMatch = result.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("LLM response was not valid JSON");
      }
    }

    return {
      output: parsed,
      rawResponse: result.content,
      processingTimeMs: processingTime,
      usage: result.usage,
      model: result.model
    };
  } catch (err) {
    logger.error(`[structuredOutput] Extraction error: ${err.message}`);
    throw err;
  }
}

export function validateJsonSchema(schema) {
  if (!schema) return { valid: false, error: "Schema is required" };
  if (!schema.name) return { valid: false, error: "Schema must have a 'name' field" };
  if (!schema.schema && !schema.properties) return { valid: false, error: "Schema must have a 'schema' or 'properties' field" };

  const check = schema.schema || schema;
  if (!check.type || check.type !== "object") return { valid: false, error: "Root schema must be of type 'object'" };
  if (!check.properties || typeof check.properties !== "object") return { valid: false, error: "Schema must have 'properties'" };

  return { valid: true };
}
