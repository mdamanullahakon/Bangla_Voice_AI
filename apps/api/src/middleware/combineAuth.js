import { resolveApiKey, hasScope } from "../repositories/tenantsRepo.js";
import { verifyToken } from "../services/auth.js";

export async function authenticateRequest(req, res, next) {
  const apiKey = req.header("x-api-key");
  const authHeader = req.headers.authorization;
  const cookieToken = req.cookies?.accessToken;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const jwtToken = bearerToken || cookieToken;

  if (apiKey) {
    const tenant = await resolveApiKey(apiKey);
    if (!tenant) {
      return res.status(401).json({ error: "Unauthorized. Invalid API key." });
    }
    req.tenant = tenant;
    req.authMethod = "api_key";
    return next();
  }

  if (jwtToken) {
    try {
      const decoded = verifyToken(jwtToken);
      req.tenant = {
        id: decoded.tenantId,
        name: null,
        scopes: decoded.role === "admin" ? ["read", "write", "admin"] : ["read", "write"]
      };
      req.user = { id: decoded.sub, email: decoded.email, role: decoded.role, tenantId: decoded.tenantId };
      req.authMethod = "jwt";
      return next();
    } catch {
      return res.status(401).json({ error: "Unauthorized. Invalid or expired token." });
    }
  }

  return res.status(401).json({ error: "Unauthorized. Provide API key (x-api-key) or JWT token (Authorization: Bearer)." });
}

export function requireScope(scope) {
  return (req, res, next) => {
    if (!req.tenant) return res.status(401).json({ error: "Unauthorized." });
    if (!hasScope(req.tenant.scopes, scope)) {
      return res.status(403).json({ error: `Forbidden. Missing scope: ${scope}.` });
    }
    return next();
  };
}
