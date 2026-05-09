import logger from '../logger.js';

export class STTEngine {
  constructor(provider) {
    this.provider = provider;
    this.client = null;
  }

  async initialize() {
    switch (this.provider) {
      case 'deepgram':
        await this.initDeepgram();
        break;
      case 'gladia':
        await this.initGladia();
        break;
      default:
        logger.warn(`[STT] Unknown provider: ${this.provider}, falling back to mock`);
        this.client = 'mock';
    }
  }

  async initDeepgram() {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) {
      logger.warn('[STT] Deepgram API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    try {
      const { createClient } = await import('@deepgram/sdk');
      this.client = createClient(apiKey);
      logger.info('[STT] Deepgram initialized');
    } catch (err) {
      logger.warn('[STT] Deepgram SDK not available, using mock mode');
      this.client = 'mock';
    }
  }

  async initGladia() {
    const apiKey = process.env.GLADIA_API_KEY;
    if (!apiKey) {
      logger.warn('[STT] Gladia API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    this.client = {
      apiKey,
      baseUrl: 'https://api.gladia.io/v2/transcription'
    };
    logger.info('[STT] Gladia initialized');
  }

  async transcribe(audioBuffer, language = 'bn-BD') {
    if (this.client === 'mock') {
      return this.mockTranscribe(audioBuffer, language);
    }

    switch (this.provider) {
      case 'deepgram':
        return this.transcribeDeepgram(audioBuffer, language);
      case 'gladia':
        return this.transcribeGladia(audioBuffer, language);
      default:
        return this.mockTranscribe(audioBuffer, language);
    }
  }

  async transcribeDeepgram(audioBuffer, language) {
    const deepgramLanguage = language === 'bn-BD' ? 'bn' : language.split('-')[0];
    const result = await this.client.listen.prerecorded.transcribeFile(audioBuffer, {
      model: 'nova-2',
      language: deepgramLanguage,
      punctuate: true,
      utterances: true
    });

    const channel = result.result?.results?.channels?.[0];
    if (!channel || !channel.alternatives?.[0]) {
      return { text: '', confidence: 0, words: [] };
    }

    const transcript = channel.alternatives[0];
    return {
      text: transcript.transcript || '',
      confidence: transcript.confidence || 0,
      words: transcript.words || []
    };
  }

  async transcribeGladia(audioBuffer, language) {
    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: 'audio/wav' });
    formData.append('audio', blob, 'audio.wav');
    formData.append('language', language);
    formData.append('transcription_hint', language === 'bn-BD' ? 'bengali' : '');

    const res = await fetch(this.client.baseUrl, {
      method: 'POST',
      headers: { 'x-gladia-key': this.client.apiKey },
      body: formData
    });

    if (!res.ok) throw new Error(`Gladia API error: ${res.status}`);
    const data = await res.json();

    return {
      text: data.result?.transcription || '',
      confidence: data.result?.confidence || 0,
      words: data.result?.words || []
    };
  }

  async mockTranscribe(audioBuffer, language) {
    return {
      text: '[mock transcription]',
      confidence: 0.5,
      words: []
    };
  }

  cleanup() {
    this.client = null;
  }
}
