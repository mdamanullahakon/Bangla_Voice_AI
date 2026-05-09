import { resolveApiKey, hasScope } from "../repositories/tenantsRepo.js";

export async function tenantApiKeyGuard(req, res, next) {
  const incomingApiKey = req.header("x-api-key");
  if (!incomingApiKey) {
    return res.status(401).json({ error: "Unauthorized. Missing API key." });
  }

  const tenant = await resolveApiKey(incomingApiKey);
  if (!tenant) {
    return res.status(401).json({ error: "Unauthorized. Invalid API key." });
  }

  req.tenant = tenant;
  return next();
}

export function requireScope(scope) {
  return (req, res, next) => {
    const tenant = req.tenant;
    if (!tenant) return res.status(401).json({ error: "Unauthorized." });
    if (!hasScope(tenant.scopes, scope)) {
      return res.status(403).json({ error: `Forbidden. Missing scope: ${scope}.` });
    }
    return next();
  };
}
