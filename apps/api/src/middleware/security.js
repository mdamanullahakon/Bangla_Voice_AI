import { query } from "../db.js";

export async function isIpBlocked(ip) {
  const result = await query(
    `SELECT * FROM ip_blocks 
     WHERE ip_address = $1 
     AND (expires_at IS NULL OR expires_at > NOW())`,
    [ip]
  );
  return result.rows[0] || null;
}

export function ipBlockMiddleware(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress;

  isIpBlocked(ip).then(block => {
    if (block) {
      return res.status(403).json({
        error: "Access denied",
        reason: block.reason || "IP has been blocked",
        blockedUntil: block.expires_at || "indefinitely"
      });
    }
    next();
  }).catch(() => next());
}

export async function blockIp(ip, reason, blockedBy, expiresAt) {
  await query(
    `INSERT INTO ip_blocks (ip_address, reason, blocked_by, expires_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (ip_address) DO UPDATE SET reason = $2, blocked_by = $3, expires_at = $4, created_at = NOW()`,
    [ip, reason, blockedBy, expiresAt]
  );
}

export async function unblockIp(ip) {
  await query("DELETE FROM ip_blocks WHERE ip_address = $1", [ip]);
}

export function webhookSignatureMiddleware(req, res, next) {
  if (process.env.TWILIO_SIGNATURE_REQUIRED !== "true") {
    return next();
  }

  const signature = req.headers["x-twilio-signature"];
  if (!signature) {
    return res.status(401).json({ error: "Missing Twilio signature" });
  }

  import("./twilioSignature.js").then(({ validateTwilioSignature }) => {
    const url = `${process.env.PUBLIC_URL || "http://localhost:4000"}${req.originalUrl}`;
    const isValid = validateTwilioSignature(signature, url, req.body);

    if (!isValid) {
      return res.status(401).json({ error: "Invalid Twilio signature" });
    }

    next();
  }).catch(() => next());
}

export function requireHttps(req, res, next) {
  if (process.env.NODE_ENV === "production" && req.protocol !== "https" && !req.get("x-forwarded-proto")?.includes("https")) {
    return res.status(403).json({ error: "HTTPS required" });
  }
  next();
}
