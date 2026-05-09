export class TurnManager {
  constructor(pipeline) {
    this.pipeline = pipeline;
    this.interrupted = false;
    this.lastActivity = Date.now();
    this.speechTimeout = parseInt(process.env.SPEECH_TIMEOUT_MS) || 2000;
    this.interruptionEnabled = process.env.INTERRUPTION_ENABLED !== 'false';
    this.activityTimer = null;
    this._ws = null;
  }

  activityDetected(ws) {
    this.lastActivity = Date.now();
    this._ws = ws;

    if (this.activityTimer) {
      clearTimeout(this.activityTimer);
    }

    this.activityTimer = setTimeout(() => {
      this.handleEndOfSpeech();
    }, this.speechTimeout);
  }

  handleEndOfSpeech() {
    const ws = this._ws;
    if (!ws) return;
    if (this.pipeline.audioBuffer.hasContent()) {
      this.pipeline.audioBuffer.markComplete();
      this.pipeline.processCompleteUtterance(ws);
    }
  }

  handleInterrupt(ws) {
    if (!this.interruptionEnabled) return;

    this.interrupted = true;
    this.pipeline.isSpeaking = false;
    this.pipeline.isListening = true;
    this.pipeline.audioBuffer.reset();

    if (this.activityTimer) {
      clearTimeout(this.activityTimer);
      this.activityTimer = null;
    }

    ws.send(JSON.stringify({
      type: 'interrupted',
      timestamp: Date.now()
    }));
  }

  wasInterrupted() {
    return this.interrupted;
  }

  clearInterrupt() {
    this.interrupted = false;
  }

  reset() {
    this.interrupted = false;
    this.lastActivity = Date.now();
    if (this.activityTimer) {
      clearTimeout(this.activityTimer);
      this.activityTimer = null;
    }
  }
}
