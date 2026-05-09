import logger from "./logger.js";

export async function deepgramTranscribe(audioBuffer, options = {}) {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPGRAM_API_KEY not configured");
  }

  try {
    const url = `https://api.deepgram.com/v1/listen?model=${options.model || "nova-2"}&language=${options.language || "bn-BD"}&smart_format=true&punctuate=true`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "audio/wav"
      },
      body: audioBuffer
    });

    if (!response.ok) {
      throw new Error(`Deepgram API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const transcript = data.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";

    return {
      transcript,
      confidence: data.results?.channels?.[0]?.alternatives?.[0]?.confidence || 0,
      words: data.results?.channels?.[0]?.alternatives?.[0]?.words || [],
      language: data.results?.channels?.[0]?.detected_language || options.language,
      duration: data.metadata?.duration || 0
    };
  } catch (err) {
    logger.error(`[deepgram] Transcription error: ${err.message}`);
    throw err;
  }
}

export async function deepgramHealth() {
  try {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) return { status: "unconfigured" };

    const response = await fetch("https://api.deepgram.com/v1/projects/me", {
      headers: { Authorization: `Token ${apiKey}` }
    });

    if (response.ok) {
      return { status: "healthy" };
    }

    return { status: "error", message: `HTTP ${response.status}` };
  } catch (err) {
    return { status: "error", message: err.message };
  }
}
