import jwt from "jsonwebtoken";

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is required for WebSocket auth");
  }
  return secret;
}

export function verifyWsToken(token) {
  try {
    const decoded = jwt.verify(token, getSecret());
    return {
      ok: true,
      user: {
        id: decoded.sub,
        email: decoded.email,
        role: decoded.role,
        tenantId: decoded.tenantId
      }
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
