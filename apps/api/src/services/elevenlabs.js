import logger from "./logger.js";

export async function elevenlabsSynthesize(text, options = {}) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY not configured");
  }

  try {
    const voiceId = options.voiceId || process.env.DEFAULT_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";

    const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text,
        model_id: options.model || "eleven_multilingual_v2",
        voice_settings: {
          stability: options.stability ?? 0.5,
          similarity_boost: options.similarityBoost ?? 0.75,
          style: options.style ?? 0,
          use_speaker_boost: true
        }
      })
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`ElevenLabs API error: ${response.status} ${errorBody}`);
    }

    const audioBuffer = await response.arrayBuffer();

    return {
      audioBuffer: Buffer.from(audioBuffer),
      contentType: response.headers.get("content-type") || "audio/mpeg",
      characterCount: text.length
    };
  } catch (err) {
    logger.error(`[elevenlabs] TTS error: ${err.message}`);
    throw err;
  }
}

export async function elevenlabsHealth() {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) return { status: "unconfigured" };

    const response = await fetch("https://api.elevenlabs.io/v1/user", {
      headers: { "xi-api-key": apiKey }
    });

    if (response.ok) {
      const data = await response.json();
      return {
        status: "healthy",
        subscription: data.subscription?.tier || "unknown",
        characterCount: data.subscription?.character_count || 0,
        characterLimit: data.subscription?.character_limit || 0
      };
    }

    return { status: "error", message: `HTTP ${response.status}` };
  } catch (err) {
    return { status: "error", message: err.message };
  }
}
