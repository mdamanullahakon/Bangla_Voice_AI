export class BVAIClient {
  constructor(options = {}) {
    this.apiBaseUrl = options.apiBaseUrl || "/api";
    this.orchestratorUrl = options.orchestratorUrl || import.meta.env.VITE_ORCHESTRATOR_URL || "ws://localhost:4001";
    this.apiKey = options.apiKey;
    this.ws = null;
    this.audioContext = null;
    this.mediaStream = null;
    this.audioProcessor = null;
    this.onTranscript = options.onTranscript || null;
    this.onAudio = options.onAudio || null;
    this.onStatus = options.onStatus || null;
    this.onError = options.onError || null;
    this.isConnected = false;
  }

  async connect(agentId, tenantId) {
    const sessionId = `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const wsUrl = `${this.orchestratorUrl}/ws?sessionId=${sessionId}&agentId=${agentId}&tenantId=${tenantId}`;

    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        this._emitStatus("connected");
        resolve({ sessionId, status: "connected" });
      };

      this.ws.onmessage = async (event) => {
        const data = JSON.parse(event.data);
        await this._handleMessage(data);
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this._emitStatus("disconnected");
      };

      this.ws.onerror = (err) => {
        this._emitError("WebSocket error", err);
        reject(err);
      };
    });
  }

  async startAudioInput() {
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new AudioContext({ sampleRate: 16000 });
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);

      const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (e) => {
        if (!this.isConnected || !this.ws) return;
        const input = e.inputBuffer.getChannelData(0);
        const pcm = this._float32ToPCM16(input);
        const base64 = btoa(String.fromCharCode(...pcm));
        this.ws.send(JSON.stringify({ type: "audio", audio: base64 }));
      };

      source.connect(processor);
      processor.connect(this.audioContext.destination);
      this.audioProcessor = { source, processor };
      this._emitStatus("listening");
    } catch (err) {
      this._emitError("Microphone access denied", err);
      throw err;
    }
  }

  stopAudioInput() {
    if (this.audioProcessor) {
      this.audioProcessor.processor.disconnect();
      this.audioProcessor.source.disconnect();
      this.audioProcessor = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }

  sendText(text) {
    if (!this.isConnected || !this.ws) {
      this._emitError("Not connected");
      return;
    }
    this.ws.send(JSON.stringify({ type: "text", text }));
  }

  interrupt() {
    if (!this.isConnected || !this.ws) return;
    this.ws.send(JSON.stringify({ type: "interrupt" }));
  }

  disconnect() {
    this.stopAudioInput();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
  }

  async _handleMessage(data) {
    switch (data.type) {
      case "session.started":
        this._emitStatus("session_started");
        break;
      case "transcript":
        if (this.onTranscript) this.onTranscript(data);
        break;
      case "audio":
        if (this.onAudio) this.onAudio(data);
        await this._playAudio(data.audio);
        break;
      case "audio.start":
        this._emitStatus("speaking");
        break;
      case "audio.end":
        this._emitStatus("listening");
        break;
      case "interrupted":
        this._emitStatus("interrupted");
        break;
      case "dtmf.received":
        this._emitStatus("dtmf_received");
        break;
    }
  }

  async _playAudio(base64Audio) {
    if (!this.onAudio) {
      const audioContext = new AudioContext({ sampleRate: 16000 });
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const audioBuffer = audioContext.createBuffer(1, bytes.length / 2, 16000);
      const channelData = audioBuffer.getChannelData(0);
      const int16Array = new Int16Array(bytes.buffer);
      for (let i = 0; i < int16Array.length; i++) {
        channelData[i] = int16Array[i] / 32768;
      }
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start();
    }
  }

  _float32ToPCM16(float32Array) {
    const pcm16 = new Uint8Array(float32Array.length * 2);
    const view = new DataView(pcm16.buffer);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return pcm16;
  }

  _emitStatus(status) {
    if (this.onStatus) this.onStatus(status);
  }

  _emitError(message, error) {
    if (this.onError) this.onError(message, error);
  }
}
