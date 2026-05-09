import logger from '../logger.js';

export class TTSEngine {
  constructor(provider) {
    this.provider = provider;
    this.client = null;
  }

  async initialize(voiceId) {
    this.voiceId = voiceId || process.env.DEFAULT_VOICE_ID;

    switch (this.provider) {
      case 'elevenlabs':
        await this.initElevenLabs();
        break;
      case 'playht':
        await this.initPlayHT();
        break;
      case 'cartesia':
        await this.initCartesia();
        break;
      default:
        logger.warn(`[TTS] Unknown provider: ${this.provider}, falling back to mock`);
        this.client = 'mock';
    }
  }

  async initElevenLabs() {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      logger.warn('[TTS] ElevenLabs API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    this.client = {
      apiKey,
      baseUrl: 'https://api.elevenlabs.io/v1'
    };
    logger.info(`[TTS] ElevenLabs initialized with voice: ${this.voiceId || 'default'}`);
  }

  async initPlayHT() {
    const apiKey = process.env.PLAYHT_API_KEY;
    if (!apiKey) {
      logger.warn('[TTS] PlayHT API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    this.client = {
      apiKey,
      baseUrl: 'https://api.play.ht/api/v2'
    };
    logger.info(`[TTS] PlayHT initialized with voice: ${this.voiceId || 'default'}`);
  }

  async initCartesia() {
    const apiKey = process.env.CARTESIA_API_KEY;
    if (!apiKey) {
      logger.warn('[TTS] Cartesia API key not set, using mock mode');
      this.client = 'mock';
      return;
    }

    this.client = {
      apiKey,
      baseUrl: 'https://api.cartesia.ai'
    };
    logger.info(`[TTS] Cartesia initialized with voice: ${this.voiceId || 'default'}`);
  }

  async synthesize(text) {
    if (this.client === 'mock' || !text) {
      return [];
    }

    switch (this.provider) {
      case 'elevenlabs':
        return this.synthesizeElevenLabs(text);
      case 'playht':
        return this.synthesizePlayHT(text);
      case 'cartesia':
        return this.synthesizeCartesia(text);
      default:
        return [];
    }
  }

  async synthesizeElevenLabs(text) {
    const voiceId = this.voiceId || '21m00Tcm4TlvDq8ikWAM';
    const res = await fetch(
      `${this.client.baseUrl}/text-to-speech/${voiceId}/stream?output_format=pcm_16000`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': this.client.apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75
          }
        })
      }
    );

    if (!res.ok) throw new Error(`ElevenLabs API error: ${res.status}`);

    const buffer = await res.arrayBuffer();
    const chunks = this.chunkAudio(Buffer.from(buffer), 2048);
    return chunks;
  }

  async synthesizePlayHT(text) {
    const res = await fetch(`${this.client.baseUrl}/convert`, {
      method: 'POST',
      headers: {
        'AUTHORIZATION': this.client.apiKey,
        'Content-Type': 'application/json',
        'X-USER-ID': process.env.PLAYHT_USER_ID || ''
      },
      body: JSON.stringify({
        text,
        voice: this.voiceId || 's3://voice-cloning-zero-shot/b9933753-1f5a-4ce5-b4cd-9908415bf2c4/original/manifest.json',
        output_format: 'wav',
        sample_rate: 16000
      })
    });

    if (!res.ok) throw new Error(`PlayHT API error: ${res.status}`);

    const data = await res.json();
    const jobId = data.id;

    let audioUrl = null;
    const maxAttempts = 30;
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000));

      const statusRes = await fetch(`${this.client.baseUrl}/convert/${jobId}`, {
        headers: {
          'AUTHORIZATION': this.client.apiKey,
          'X-USER-ID': process.env.PLAYHT_USER_ID || ''
        }
      });

      if (!statusRes.ok) continue;
      const statusData = await statusRes.json();

      if (statusData.status === 'completed' && statusData.audio_url) {
        audioUrl = statusData.audio_url;
        break;
      }
      if (statusData.status === 'failed') {
        throw new Error(`PlayHT conversion failed: ${statusData.message || 'unknown error'}`);
      }
    }

    if (!audioUrl) throw new Error('PlayHT conversion timed out');

    const audioRes = await fetch(audioUrl);
    if (!audioRes.ok) throw new Error(`PlayHT audio download failed: ${audioRes.status}`);
    const buffer = await audioRes.arrayBuffer();
    const chunks = this.chunkAudio(Buffer.from(buffer), 2048);
    return chunks;
  }

  async synthesizeCartesia(text) {
    const res = await fetch(`${this.client.baseUrl}/tts/bytes`, {
      method: 'POST',
      headers: {
        'X-API-Key': this.client.apiKey,
        'Cartesia-Version': '2024-06-10',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model_id: 'sonic-multilingual',
        transcript: text,
        voice: { mode: 'id', id: this.voiceId || 'a0e99841-438c-4a64-b679-ae501e7d6091' },
        output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: 16000 },
        language: 'bn'
      })
    });

    if (!res.ok) throw new Error(`Cartesia API error: ${res.status}`);

    const buffer = await res.arrayBuffer();
    const chunks = this.chunkAudio(Buffer.from(buffer), 2048);
    return chunks;
  }

  chunkAudio(buffer, chunkSize) {
    const chunks = [];
    for (let i = 0; i < buffer.length; i += chunkSize) {
      const slice = buffer.slice(i, i + chunkSize);
      chunks.push(slice.toString('base64'));
    }
    return chunks;
  }

  cleanup() {
    this.client = null;
  }
}
