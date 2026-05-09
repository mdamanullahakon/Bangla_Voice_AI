import logger from "../services/logger.js";

const VALID_ERROR_STATUSES = new Set([400, 401, 403, 404, 409, 422, 429, 500, 502, 503]);

export function errorHandler(err, req, res, _next) {
  const requestId = req.id || `err-${Date.now()}`;

  logger.error(`[Error][${requestId}] ${err.message}`, {
    requestId,
    path: req.path,
    method: req.method,
    status: err.status,
    code: err.code,
    stack: err.stack
  });

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON in request body" });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }

  if (err.code === "23505") {
    return res.status(409).json({ error: "Resource already exists" });
  }

  if (err.code === "23503") {
    return res.status(400).json({ error: "Referenced resource not found" });
  }

  const status = VALID_ERROR_STATUSES.has(err.status) ? err.status : 500;

  res.status(status).json({
    error: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
    ...(process.env.NODE_ENV !== "production" ? { requestId } : {})
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: "Route not found" });
}
