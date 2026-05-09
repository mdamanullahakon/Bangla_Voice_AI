import { openaiChat } from "./openai.js";
import logger from "./logger.js";

export async function analyzeSentiment(text, context = {}) {
  const systemPrompt = "You are a sentiment analysis assistant. Analyze the customer's sentiment in the given text. Return ONLY a valid JSON object with score (1-10) and label (positive/neutral/negative).";

  const result = await openaiChat([
    { role: "system", content: systemPrompt },
    { role: "user", content: `Analyze the sentiment of this customer message:\n\n"${text}"` }
  ], {
    model: "gpt-4o-mini",
    temperature: 0.1,
    maxTokens: 100,
    responseFormat: {
      type: "json_schema",
      json_schema: {
        name: "sentiment",
        strict: true,
        schema: {
          type: "object",
          properties: {
            score: { type: "integer", description: "Sentiment score 1-10", minimum: 1, maximum: 10 },
            label: { type: "string", enum: ["positive", "neutral", "negative"] },
            confidence: { type: "number", description: "Confidence 0-1", minimum: 0, maximum: 1 }
          },
          required: ["score", "label"]
        }
      }
    }
  });

  try {
    return JSON.parse(result.content);
  } catch {
    return { score: 5, label: "neutral", confidence: 0.5 };
  }
}

export function aggregateSentiment(scores) {
  if (!scores || scores.length === 0) {
    return { score: 5, label: "neutral" };
  }

  const avgScore = scores.reduce((sum, s) => sum + (s.score || 5), 0) / scores.length;

  const labelCounts = { positive: 0, neutral: 0, negative: 0 };
  scores.forEach(s => {
    if (labelCounts[s.label] !== undefined) labelCounts[s.label]++;
  });

  let dominantLabel = "neutral";
  let maxCount = 0;
  for (const [label, count] of Object.entries(labelCounts)) {
    if (count > maxCount) { maxCount = count; dominantLabel = label; }
  }

  return {
    score: Math.round(avgScore * 10) / 10,
    label: dominantLabel,
    samples: scores.length
  };
}

export async function analyzeTranscriptSentiment(transcript) {
  if (!transcript || transcript.length < 20) {
    return { score: 5, label: "neutral", samples: 0 };
  }

  const segments = splitTranscript(transcript);
  const results = [];

  for (const segment of segments) {
    try {
      const result = await analyzeSentiment(segment);
      results.push(result);
    } catch {
      results.push({ score: 5, label: "neutral" });
    }
  }

  return { ...aggregateSentiment(results), segments: results };
}

function splitTranscript(text, maxLength = 500) {
  const sentences = text.split(/[.!?\n]+/).filter(s => s.trim().length > 0);
  const segments = [];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length > maxLength && current.length > 0) {
      segments.push(current.trim());
      current = sentence;
    } else {
      current += (current ? ". " : "") + sentence;
    }
  }
  if (current.trim()) segments.push(current.trim());

  return segments.length > 0 ? segments : [text.slice(0, maxLength)];
}
