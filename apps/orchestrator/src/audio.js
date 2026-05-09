export class AudioBuffer {
  constructor() {
    this.chunks = [];
    this.sampleRate = parseInt(process.env.AUDIO_SAMPLE_RATE) || 16000;
    this.chunkSize = parseInt(process.env.AUDIO_CHUNK_SIZE) || 1024;
    this.speechThreshold = 0.01;
    this.minUtteranceLength = this.sampleRate * 0.3;
    this.maxUtteranceLength = this.sampleRate * 30;
    this.totalSamples = 0;
    this.isSpeech = false;
    this.isComplete = false;
  }

  addChunk(audioData) {
    const buffer = Buffer.from(audioData, 'base64');
    this.chunks.push(buffer);
    this.totalSamples += buffer.length / 2;

    if (!this.isSpeech && this.detectSpeech(buffer)) {
      this.isSpeech = true;
    }
  }

  detectSpeech(buffer) {
    const uint8 = new Uint8Array(buffer);
    const samples = new Int16Array(uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength));
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += Math.abs(samples[i]) / 32768;
    }
    const avg = sum / samples.length;
    return avg > this.speechThreshold;
  }

  isSpeechDetected() {
    return this.isSpeech;
  }

  isCompleteUtterance() {
    return this.totalSamples >= this.maxUtteranceLength || this.isComplete;
  }

  hasContent() {
    return this.totalSamples > 0;
  }

  markComplete() {
    this.isComplete = true;
  }

  getBuffer() {
    return Buffer.concat(this.chunks);
  }

  getDuration() {
    return this.totalSamples / this.sampleRate;
  }

  reset() {
    this.chunks = [];
    this.totalSamples = 0;
    this.isSpeech = false;
    this.isComplete = false;
  }
}
