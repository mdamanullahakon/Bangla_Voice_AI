import crypto from "crypto";

function getExpectedSignature(url, bodyObject, authToken) {
  const sortedKeys = Object.keys(bodyObject || {}).sort();
  let payload = url;

  for (const key of sortedKeys) {
    payload += `${key}${bodyObject[key]}`;
  }

  return crypto
    .createHmac("sha1", authToken)
    .update(Buffer.from(payload, "utf-8"))
    .digest("base64");
}

export function verifyTwilioRequest(req) {
  const signatureRequired =
    String(process.env.TWILIO_SIGNATURE_REQUIRED || "true").toLowerCase() !==
    "false";
  if (!signatureRequired) {
    return { ok: true, reason: "signature_check_disabled" };
  }

  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!authToken) return { ok: true, reason: "token_not_configured" };

  const signature = req.header("x-twilio-signature");
  if (!signature) return { ok: false, reason: "missing_signature" };

  const incomingProtocol = req.header("x-forwarded-proto") || req.protocol;
  const incomingHost = req.header("host");
  const url = `${incomingProtocol}://${incomingHost}${req.originalUrl}`;
  const expectedSignature = getExpectedSignature(url, req.body || {}, authToken);

  const isValid =
    signature.length === expectedSignature.length &&
    crypto.timingSafeEqual(
      Buffer.from(signature, "utf-8"),
      Buffer.from(expectedSignature, "utf-8")
    );

  return { ok: isValid, reason: isValid ? "verified" : "invalid_signature" };
}
