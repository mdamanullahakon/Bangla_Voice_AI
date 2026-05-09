import { STTEngine } from './stt/index.js';
import { LLMEngine } from './llm/index.js';
import { TTSEngine } from './tts/index.js';
import { TurnManager } from './turn.js';
import { AudioBuffer } from './audio.js';
import logger from './logger.js';

export class VoicePipeline {
  constructor(config) {
    this.sessionId = config.sessionId;
    this.agentId = config.agentId;
    this.tenantId = config.tenantId;
    this.sessionManager = config.sessionManager;

    this.stt = null;
    this.llm = null;
    this.tts = null;
    this.turnManager = new TurnManager(this);
    this.audioBuffer = new AudioBuffer();

    this.isSpeaking = false;
    this.isListening = true;
    this.conversationHistory = [];
    this.agentConfig = null;
    this.sentimentScores = [];
    this.voicemailTimer = null;
    this.voicemailTimeout = parseInt(process.env.VOICEMAIL_TIMEOUT_MS) || 5000;
    this.firstAssistantMessageSent = false;
    this.voicemailDetected = false;
  }

  async initialize() {
    this.agentConfig = await this.fetchAgentConfig();

    const sttProvider = this.agentConfig.sttProvider || process.env.DEFAULT_STT_PROVIDER || 'deepgram';
    const llmProvider = this.agentConfig.llmProvider || process.env.DEFAULT_LLM_PROVIDER || 'openai';
    const llmModel = this.agentConfig.model || process.env.DEFAULT_LLM_MODEL || 'gpt-4o-mini';
    const ttsProvider = this.agentConfig.ttsProvider || process.env.DEFAULT_TTS_PROVIDER || 'elevenlabs';

    this.stt = new STTEngine(sttProvider);
    await this.stt.initialize();

    this.llm = new LLMEngine(llmProvider, llmModel);
    await this.llm.initialize();

    this.tts = new TTSEngine(ttsProvider);
    await this.tts.initialize(this.agentConfig.voiceId);

    logger.info(`[Pipeline ${this.sessionId}] Initialized: STT=${sttProvider}, LLM=${llmProvider}/${llmModel}, TTS=${ttsProvider}`);
  }

  async fetchAgentConfig() {
    const apiBase = process.env.API_BASE_URL || 'http://localhost:4000';
    const apiKey = process.env.INTERNAL_API_KEY;
    const res = await fetch(`${apiBase}/v1/agents/${this.agentId}`, {
      headers: { 'x-api-key': apiKey }
    });
    if (!res.ok) throw new Error(`Failed to fetch agent config: ${res.status}`);
    const agent = await res.json();

    return {
      ...agent,
      systemPrompt: agent.systemPrompt || 'You are a helpful assistant.',
      language: agent.language || 'bn-BD',
      sttProvider: agent.sttProvider,
      llmProvider: agent.llmProvider,
      ttsProvider: agent.ttsProvider,
      voiceId: agent.voiceId,
      model: agent.model,
      tools: agent.tools || [],
      knowledgeBases: agent.knowledgeBases || []
    };
  }

  async handleMessage(message, ws) {
    switch (message.type) {
      case 'audio':
        await this.handleAudioInput(message.audio, ws);
        break;
      case 'text':
        await this.handleTextInput(message.text, ws);
        break;
      case 'interrupt':
        this.turnManager.handleInterrupt(ws);
        break;
      case 'dtmf':
        await this.handleDTMF(message.digit, ws);
        break;
      default:
        logger.info(`[Pipeline ${this.sessionId}] Unknown message type: ${message.type}`);
    }
  }

  startVoicemailTimer(ws) {
    this.clearVoicemailTimer();
    this.voicemailTimer = setTimeout(() => {
      if (!this.voicemailDetected && this.firstAssistantMessageSent) {
        this.voicemailDetected = true;
        logger.info(`[Pipeline ${this.sessionId}] Voicemail detected - no user response after first message`);
        if (ws.readyState === 1) {
          ws.send(JSON.stringify({
            type: 'voicemail.detected',
            timestamp: Date.now()
          }));
        }
        this.isListening = false;
        this.isSpeaking = false;
      }
    }, this.voicemailTimeout);
  }

  clearVoicemailTimer() {
    if (this.voicemailTimer) {
      clearTimeout(this.voicemailTimer);
      this.voicemailTimer = null;
    }
  }

  async handleAudioInput(audioData, ws) {
    if (!this.isListening || this.isSpeaking) return;

    this.audioBuffer.addChunk(audioData);

    if (this.audioBuffer.isSpeechDetected()) {
      this.turnManager.activityDetected(ws);
      this.clearVoicemailTimer();
    }

    if (this.audioBuffer.isCompleteUtterance()) {
      await this.processCompleteUtterance(ws);
    }
  }

  async processCompleteUtterance(ws) {
    const audioBuffer = this.audioBuffer.getBuffer();
    this.audioBuffer.reset();

    if (audioBuffer.length === 0) return;

    try {
      const transcript = await this.stt.transcribe(audioBuffer, this.agentConfig.language);
      if (!transcript || !transcript.text.trim()) return;

      this.conversationHistory.push({ role: 'user', content: transcript.text });

      const sentimentScore = this.analyzeBasicSentiment(transcript.text);
      this.sentimentScores.push(sentimentScore);

      ws.send(JSON.stringify({
        type: 'transcript',
        text: transcript.text,
        speaker: 'user',
        sentiment: sentimentScore,
        timestamp: Date.now()
      }));

      await this.generateResponse(ws);
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] STT error:`, err.message);
      ws.send(JSON.stringify({
        type: 'error',
        message: 'Speech recognition failed. Please try again.',
        timestamp: Date.now()
      }));
      this.isSpeaking = false;
      this.isListening = true;
    }
  }

  async handleTextInput(text, ws) {
    this.conversationHistory.push({ role: 'user', content: text });

    ws.send(JSON.stringify({
      type: 'transcript',
      text,
      speaker: 'user',
      timestamp: Date.now()
    }));

    await this.generateResponse(ws);
  }

  async generateResponse(ws) {
    this.isSpeaking = true;
    this.isListening = false;

    const messages = [
      { role: 'system', content: this.buildSystemPrompt() },
      ...this.conversationHistory.slice(-20)
    ];

    try {
      const response = await this.llm.chat(messages, this.agentConfig.tools);

      if (response.toolCalls && response.toolCalls.length > 0) {
        const toolResults = await this.executeToolCalls(response.toolCalls, ws);
        messages.push(response.message);
        for (const result of toolResults) {
          messages.push(result);
        }

        const followUp = await this.llm.chat(messages);
        await this.speakResponse(followUp.content, ws);
      } else {
        await this.speakResponse(response.content, ws);
      }
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] LLM error:`, err.message);
      ws.send(JSON.stringify({
        type: 'error',
        message: 'I encountered an error. Please try again.',
        timestamp: Date.now()
      }));
      this.isSpeaking = false;
      this.isListening = true;
    }
  }

  analyzeBasicSentiment(text) {
    const positiveWords = ['good', 'great', 'thanks', 'thank', 'yes', 'awesome', 'perfect', 'happy', 'love', 'wonderful', 'excellent', 'amazing', ' pleased', 'helpful', 'solved'];
    const negativeWords = ['bad', 'terrible', 'worst', 'hate', 'angry', 'frustrated', 'useless', 'awful', 'horrible', 'stupid', 'disappointed', 'annoyed', 'wrong', 'not working', 'broken'];

    const lower = text.toLowerCase();
    let score = 5;

    for (const word of positiveWords) {
      if (lower.includes(word)) score += 1;
    }
    for (const word of negativeWords) {
      if (lower.includes(word)) score -= 1.5;
    }

    score = Math.max(1, Math.min(10, score));
    let label = 'neutral';
    if (score >= 7) label = 'positive';
    else if (score <= 3) label = 'negative';

    return { score, label };
  }

  getAggregateSentiment() {
    if (this.sentimentScores.length === 0) return { score: 5, label: 'neutral' };
    const avg = this.sentimentScores.reduce((s, x) => s + x.score, 0) / this.sentimentScores.length;
    const labelCounts = { positive: 0, neutral: 0, negative: 0 };
    this.sentimentScores.forEach(s => { if (labelCounts[s.label] !== undefined) labelCounts[s.label]++; });
    let dominant = 'neutral';
    let max = 0;
    for (const [l, c] of Object.entries(labelCounts)) { if (c > max) { max = c; dominant = l; } }
    return { score: Math.round(avg * 10) / 10, label: dominant, samples: this.sentimentScores.length };
  }

  async speakResponse(text, ws) {
    if (!text) {
      this.isSpeaking = false;
      this.isListening = true;
      if (!this.firstAssistantMessageSent) {
        this.firstAssistantMessageSent = true;
        this.startVoicemailTimer(ws);
      }
      return;
    }

    ws.send(JSON.stringify({
      type: 'transcript',
      text,
      speaker: 'assistant',
      timestamp: Date.now()
    }));

    this.conversationHistory.push({ role: 'assistant', content: text });

    if (!this.firstAssistantMessageSent) {
      this.firstAssistantMessageSent = true;
    }

    try {
      const audioChunks = await this.tts.synthesize(text);

      ws.send(JSON.stringify({
        type: 'audio.start',
        timestamp: Date.now()
      }));

      const chunkDelay = parseInt(process.env.TTS_CHUNK_DELAY_MS) || 40;

      for (const chunk of audioChunks) {
        if (this.turnManager.wasInterrupted()) {
          this.turnManager.clearInterrupt();
          this.isSpeaking = false;
          this.isListening = true;
          return;
        }

        ws.send(JSON.stringify({
          type: 'audio',
          audio: chunk,
          timestamp: Date.now()
        }));

        await new Promise(resolve => setTimeout(resolve, chunkDelay));
      }

      ws.send(JSON.stringify({
        type: 'audio.end',
        timestamp: Date.now()
      }));
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] TTS error:`, err.message);
      ws.send(JSON.stringify({
        type: 'error',
        message: 'Audio generation failed.',
        timestamp: Date.now()
      }));
    }

    this.isSpeaking = false;
    this.isListening = true;
  }

  buildSystemPrompt() {
    let prompt = this.agentConfig.systemPrompt;
    prompt += `\n\nLanguage: ${this.agentConfig.language}`;
    prompt += `\nRespond in the same language as the user.`;

    if (this.agentConfig.knowledgeBases.length > 0) {
      prompt += `\n\nYou have access to knowledge bases. Use them when asked about specific topics.`;
    }

    if (this.agentConfig.tools.length > 0) {
      prompt += `\n\nYou have access to tools. Use them when appropriate to help the user.`;
    }

    return prompt;
  }

  async executeToolCalls(toolCalls, ws) {
    const results = [];
    for (const toolCall of toolCalls) {
      try {
        const result = await this.executeTool(toolCall);
        results.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result)
        });
      } catch (err) {
        logger.error(`[Pipeline ${this.sessionId}] Tool execution error:`, err.message);
        results.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify({ error: err.message })
        });
      }
    }
    return results;
  }

  async executeTool(toolCall) {
    const { name, arguments: args } = toolCall.function;
    const params = typeof args === 'string' ? JSON.parse(args) : args;

    switch (name) {
      case 'apiRequest':
        return this.executeApiRequest(params);
      case 'transferCall':
        return this.executeTransferCall(params);
      case 'endCall':
        return this.executeEndCall(params);
      case 'sendSMS':
        return this.executeSendSMS(params);
      case 'sendDTMF':
        return this.executeSendDTMF(params);
      case 'knowledgeSearch':
        return this.executeKnowledgeSearch(params);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  async executeApiRequest(params) {
    const { url, method = 'GET', headers = {}, body } = params;

    const parsedUrl = new URL(url);
    const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254', '::1'];
    if (blockedHosts.includes(parsedUrl.hostname)) {
      throw new Error(`Blocked: cannot access ${parsedUrl.hostname}`);
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error(`Blocked: only http/https URLs allowed`);
    }

    const allowedDomains = process.env.TOOL_API_ALLOWLIST ? process.env.TOOL_API_ALLOWLIST.split(',') : [];
    if (allowedDomains.length > 0) {
      const isAllowed = allowedDomains.some(domain => parsedUrl.hostname.endsWith(domain.trim()));
      if (!isAllowed) {
        throw new Error(`Blocked: ${parsedUrl.hostname} is not in the allowlist`);
      }
    }

    const opts = { method, headers: { 'Content-Type': 'application/json', ...headers } };
    if (body) opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    const res = await fetch(url, opts);
    let data;
    try {
      data = await res.json();
    } catch {
      data = { raw: await res.text() };
    }
    return { status: res.status, data };
  }

  async executeTransferCall(params) {
    const { destination } = params;
    const apiBase = process.env.API_BASE_URL || 'http://localhost:4000';
    const apiKey = process.env.INTERNAL_API_KEY;
    try {
      const res = await fetch(`${apiBase}/v1/calls/${this.sessionId}/transfer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey
        },
        body: JSON.stringify({ destination })
      });
      const result = await res.json();
      return { status: 'transferring', destination, result };
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] Transfer failed:`, err.message);
      return { status: 'transfer_failed', destination, error: err.message };
    }
  }

  async executeEndCall(params) {
    const { reason } = params || {};
    const apiBase = process.env.API_BASE_URL || 'http://localhost:4000';
    const apiKey = process.env.INTERNAL_API_KEY;
    try {
      await fetch(`${apiBase}/v1/calls/${this.sessionId}/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey
        },
        body: JSON.stringify({ reason: reason || 'agent_ended' })
      });
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] End call API error:`, err.message);
    }
    return { status: 'ended', reason };
  }

  async executeSendSMS(params) {
    const { to, message } = params;
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    if (!twilioSid || !twilioToken || !fromNumber) {
      throw new Error('Twilio not configured for SMS');
    }
    const creds = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${creds}`
      },
      body: new URLSearchParams({ From: fromNumber, To: to, Body: message })
    });
    if (!res.ok) {
      throw new Error(`Twilio SMS failed: ${res.status}`);
    }
    return { status: 'sent', to };
  }

  async executeSendDTMF(params) {
    const { digits } = params;
    logger.info(`[Pipeline ${this.sessionId}] DTMF: ${digits}`);
    return { status: 'sent', digits };
  }

  async executeKnowledgeSearch(params) {
    const { query, knowledgeBase } = params;
    const apiBase = process.env.API_BASE_URL || 'http://localhost:4000';
    const apiKey = process.env.INTERNAL_API_KEY;
    try {
      const res = await fetch(`${apiBase}/v1/knowledge/${knowledgeBase}/search?q=${encodeURIComponent(query)}`, {
        headers: { 'x-api-key': apiKey }
      });
      if (!res.ok) return { results: [], query };
      const data = await res.json();
      return { results: data.results || [], query };
    } catch (err) {
      logger.error(`[Pipeline ${this.sessionId}] Knowledge search error:`, err.message);
      return { results: [], query };
    }
  }

  async handleDTMF(digit, ws) {
    logger.info(`[Pipeline ${this.sessionId}] DTMF received: ${digit}`);
    ws.send(JSON.stringify({
      type: 'dtmf.received',
      digit,
      timestamp: Date.now()
    }));
  }

  cleanup() {
    this.stt?.cleanup();
    this.llm?.cleanup();
    this.tts?.cleanup();
    this.audioBuffer.reset();
    this.conversationHistory = [];
    this.turnManager.reset();
    logger.info(`[Pipeline ${this.sessionId}] Cleaned up`);
  }
}
