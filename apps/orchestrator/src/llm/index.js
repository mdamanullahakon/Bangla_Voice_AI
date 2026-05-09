import logger from '../logger.js';

export class LLMEngine {
  constructor(provider, model) {
    this.provider = provider;
    this.model = model;
    this.client = null;
  }

  async initialize() {
    switch (this.provider) {
      case 'openai':
        await this.initOpenAI();
        break;
      case 'anthropic':
        await this.initAnthropic();
        break;
      case 'google':
        await this.initGoogle();
        break;
      default:
        logger.warn(`[LLM] Unknown provider: ${this.provider}, falling back to mock`);
        this.client = 'mock';
    }
  }

  async initOpenAI() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      logger.warn('[LLM] OpenAI API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    const { default: OpenAI } = await import('openai');
    this.client = new OpenAI({ apiKey });
    logger.info(`[LLM] OpenAI initialized with model: ${this.model}`);
  }

  async initAnthropic() {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.warn('[LLM] Anthropic API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    this.client = new Anthropic({ apiKey });
    logger.info(`[LLM] Anthropic initialized with model: ${this.model}`);
  }

  async initGoogle() {
    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      logger.warn('[LLM] Google API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.client = this.genAI.getGenerativeModel({ model: this.model || 'gemini-pro' });
    logger.info(`[LLM] Google initialized with model: ${this.model}`);
  }

  async chat(messages, tools = []) {
    if (this.client === 'mock') {
      return this.mockChat(messages, tools);
    }

    switch (this.provider) {
      case 'openai':
        return this.chatOpenAI(messages, tools);
      case 'anthropic':
        return this.chatAnthropic(messages, tools);
      case 'google':
        return this.chatGoogle(messages, tools);
      default:
        return this.mockChat(messages, tools);
    }
  }

  async chatOpenAI(messages, tools) {
    const params = {
      model: this.model,
      messages,
      temperature: 0.7,
      max_tokens: 500
    };

    if (tools.length > 0) {
      params.tools = this.formatToolsForOpenAI(tools);
    }

    const res = await this.client.chat.completions.create(params);
    const choice = res.choices[0];
    const message = choice.message;

    const toolCalls = message.tool_calls?.map(tc => ({
      id: tc.id,
      type: 'function',
      function: { name: tc.function.name, arguments: tc.function.arguments }
    })) || [];

    return {
      content: message.content,
      toolCalls,
      message: {
        role: 'assistant',
        content: message.content,
        tool_calls: message.tool_calls
      }
    };
  }

  async chatAnthropic(messages, tools) {
    const systemMsg = messages.find(m => m.role === 'system');
    const userMessages = messages.filter(m => m.role !== 'system');

    const anthropicMessages = userMessages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

    const params = {
      model: this.model || 'claude-3-haiku-20240307',
      max_tokens: 500,
      system: systemMsg?.content,
      messages: anthropicMessages
    };

    if (tools.length > 0) {
      params.tools = this.formatToolsForAnthropic(tools);
    }

    const res = await this.client.messages.create(params);
    const content = res.content;

    let textContent = '';
    const toolCalls = [];

    for (const block of content) {
      if (block.type === 'text') {
        textContent += block.text;
      } else if (block.type === 'tool_use') {
        toolCalls.push({
          id: block.id,
          type: 'function',
          function: { name: block.name, arguments: JSON.stringify(block.input) }
        });
      }
    }

    return {
      content: textContent,
      toolCalls,
      message: {
        role: 'assistant',
        content: textContent
      }
    };
  }

  async chatGoogle(messages, tools) {
    const systemMsg = messages.find(m => m.role === 'system');
    const nonSystemMessages = messages.filter(m => m.role !== 'system');

    const chatHistory = nonSystemMessages
      .slice(0, -1)
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

    const config = {};
    if (systemMsg) {
      config.systemInstruction = systemMsg.content;
    }

    const model = this.genAI.getGenerativeModel({
      model: this.model || 'gemini-1.5-flash',
      systemInstruction: config.systemInstruction
    });

    const lastMessage = nonSystemMessages[nonSystemMessages.length - 1];
    const result = await model.generateContent(lastMessage.content);
    const text = result.response.text();

    return {
      content: text,
      toolCalls: [],
      message: {
        role: 'assistant',
        content: text
      }
    };
  }

  formatToolsForOpenAI(tools) {
    return tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters || { type: 'object', properties: {} }
      }
    }));
  }

  formatToolsForAnthropic(tools) {
    return tools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters || { type: 'object', properties: {} }
    }));
  }

  async mockChat(messages, tools) {
    const lastMsg = messages[messages.length - 1];
    return {
      content: `[Mock] I received your message: "${lastMsg?.content || ''}"`,
      toolCalls: [],
      message: { role: 'assistant', content: `[Mock] I received your message.` }
    };
  }

  cleanup() {
    this.client = null;
  }
}
