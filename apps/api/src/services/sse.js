const MAX_CLIENTS = 1000;
const CLEANUP_INTERVAL = 30000;

const clients = new Set();

let cleanupTimer = setInterval(() => {
  for (const client of clients) {
    try {
      if (client.destroyed || client.closed) {
        clients.delete(client);
      }
    } catch {
      clients.delete(client);
    }
  }
}, CLEANUP_INTERVAL);

if (cleanupTimer.unref) cleanupTimer.unref();

export function addSSEClient(res) {
  if (clients.size >= MAX_CLIENTS) {
    res.status(503).json({ error: "Too many SSE connections. Try again later." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  res.write(":ok\n\n");
  clients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(":heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
      clients.delete(res);
    }
  }, 15000);

  if (heartbeat.unref) heartbeat.unref();

  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });

  res.on("error", () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
}

export function broadcastSSE(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const deadClients = [];

  for (const client of clients) {
    try {
      const sent = client.write(msg);
      if (!sent) {
        deadClients.push(client);
      }
    } catch {
      deadClients.push(client);
    }
  }

  for (const client of deadClients) {
    clients.delete(client);
  }
}

export function sseHandler(req, res) {
  addSSEClient(res);
}

export function getSSEClientCount() {
  return clients.size;
}
