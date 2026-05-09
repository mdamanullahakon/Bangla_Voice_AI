import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { openaiChat } from "../services/openai.js";
import logger from "../services/logger.js";

export const chatRouter = Router();
chatRouter.use(authenticateRequest);

chatRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const { messages, model, temperature, maxTokens, systemPrompt, tools } = req.body;
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "messages array is required" });
    }

    const msgs = systemPrompt
      ? [{ role: "system", content: systemPrompt }, ...messages]
      : messages;

    const result = await openaiChat(msgs, {
      model: model || process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini",
      temperature: temperature ?? 0.7,
      maxTokens: maxTokens || 1000,
      tools
    });

    res.json({
      id: `chat-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: result.model,
      choices: [{
        index: 0,
        message: { role: "assistant", content: result.content },
        finish_reason: result.toolCalls.length > 0 ? "tool_calls" : "stop"
      }],
      usage: result.usage
    });
  } catch (err) {
    logger.error({ msg: "[chat] Error", err: err.message });
    res.status(500).json({ error: err.message });
  }
});

chatRouter.post("/openai", requireScope("write"), async (req, res) => {
  try {
    const { model, messages, temperature, max_tokens, stream, tools, tool_choice } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: { message: "messages is required", type: "invalid_request_error" } });
    }

    if (stream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const result = await openaiChat(messages, {
        model: model || process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini",
        temperature: temperature ?? 0.7,
        maxTokens: max_tokens || 1000,
        tools,
        toolChoice: tool_choice
      });

      const chunk = {
        id: `chatcmpl-${Date.now()}`,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: result.model,
        choices: [{
          index: 0,
          delta: { content: result.content, role: "assistant" },
          finish_reason: result.toolCalls.length > 0 ? "tool_calls" : "stop"
        }]
      };
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    const result = await openaiChat(messages, {
      model: model || process.env.DEFAULT_LLM_MODEL || "gpt-4o-mini",
      temperature: temperature ?? 0.7,
      maxTokens: max_tokens || 1000,
      tools,
      toolChoice: tool_choice
    });

    res.json({
      id: `chatcmpl-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: result.model,
      choices: [{
        index: 0,
        message: { role: "assistant", content: result.content, tool_calls: result.toolCalls.length > 0 ? result.toolCalls : undefined },
        finish_reason: result.toolCalls.length > 0 ? "tool_calls" : "stop"
      }],
      usage: result.usage ? {
        prompt_tokens: result.usage.prompt_tokens,
        completion_tokens: result.usage.completion_tokens,
        total_tokens: result.usage.total_tokens
      } : undefined
    });
  } catch (err) {
    logger.error({ msg: "[chat/openai] Error", err: err.message });
    res.status(500).json({ error: { message: err.message, type: "server_error" } });
  }
});
