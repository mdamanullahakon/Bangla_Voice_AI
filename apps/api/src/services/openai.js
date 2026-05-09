import OpenAI from "openai";
import logger from "./logger.js";

let openaiClient = null;

export function getOpenAIClient() {
  if (openaiClient) return openaiClient;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY not configured");
  }

  openaiClient = new OpenAI({ apiKey });
  return openaiClient;
}

export async function openaiChat(messages, options = {}) {
  const client = getOpenAIClient();

  try {
    const params = {
      model: options.model || process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini",
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens || 500,
      tools: options.tools || undefined,
      tool_choice: options.toolChoice || undefined
    };

    if (options.responseFormat) {
      params.response_format = options.responseFormat;
    }

    const response = await client.chat.completions.create(params);

    return {
      content: response.choices[0]?.message?.content || "",
      toolCalls: response.choices[0]?.message?.tool_calls || [],
      usage: response.usage,
      model: response.model
    };
  } catch (err) {
    logger.error(`[openai] Chat completion error: ${err.message}`);
    throw err;
  }
}

export async function openaiEmbed(text) {
  const client = getOpenAIClient();

  try {
    const response = await client.embeddings.create({
      model: "text-embedding-ada-002",
      input: text
    });

    return response.data[0].embedding;
  } catch (err) {
    logger.error(`[openai] Embedding error: ${err.message}`);
    throw err;
  }
}

export async function openaiHealth() {
  try {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: "ping" }],
      max_tokens: 5
    });
    return { status: "healthy", model: response.model };
  } catch (err) {
    return { status: "error", message: err.message };
  }
}
