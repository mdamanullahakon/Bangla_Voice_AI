import crypto from "crypto";

export function apiKeyGuard(req, res, next) {
  const expectedApiKey = process.env.INTERNAL_API_KEY;
  if (!expectedApiKey) {
    return res.status(500).json({ error: "Internal API key not configured." });
  }

  const incomingApiKey = req.header("x-api-key");
  if (!incomingApiKey || !crypto.timingSafeEqual(
    Buffer.from(incomingApiKey, "utf-8"),
    Buffer.from(expectedApiKey, "utf-8")
  )) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  return next();
}
