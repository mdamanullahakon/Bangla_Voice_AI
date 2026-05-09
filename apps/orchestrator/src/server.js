import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { VoicePipeline } from './pipeline.js';
import { SessionManager } from './session.js';
import { TwilioMediaHandler } from './telephony/twilio.js';
import { verifyWsToken } from './auth.js';
import logger from './logger.js';

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 4001;
const sessionManager = new SessionManager();

app.get('/health', (req, res) => {
  res.json({
    service: 'orchestrator',
    status: 'healthy',
    activeSessions: sessionManager.getActiveCount(),
    timestamp: new Date().toISOString()
  });
});

app.post('/v1/sessions/:sessionId/end', (req, res) => {
  const { sessionId } = req.params;
  const session = sessionManager.getSession(sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }
  sessionManager.removeSession(sessionId);
  res.json({ status: 'ended', sessionId });
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', async (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const sessionId = url.searchParams.get('sessionId');
  const agentId = url.searchParams.get('agentId');
  const tenantId = url.searchParams.get('tenantId');
  const token = url.searchParams.get('token');

  if (!sessionId || !agentId || !tenantId) {
    ws.close(1008, 'Missing sessionId, agentId, or tenantId');
    return;
  }

  const auth = verifyWsToken(token);
  if (!auth.ok) {
    logger.error(`[Session ${sessionId}] WebSocket auth failed: ${auth.error}`);
    ws.close(1008, 'Authentication required. Provide a valid JWT token.');
    return;
  }

  if (auth.user.tenantId !== tenantId) {
    logger.error(`[Session ${sessionId}] Tenant mismatch: token has ${auth.user.tenantId}, requested ${tenantId}`);
    ws.close(1008, 'Tenant mismatch');
    return;
  }

  try {
    const pipeline = new VoicePipeline({
      sessionId,
      agentId,
      tenantId: auth.user.tenantId,
      sessionManager
    });

    await pipeline.initialize();

    sessionManager.createSession(sessionId, {
      agentId,
      tenantId: auth.user.tenantId,
      pipeline,
      ws,
      user: auth.user,
      status: 'active',
      startedAt: new Date()
    });

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        await pipeline.handleMessage(message, ws);
      } catch (err) {
        logger.error(`[Session ${sessionId}] Message error:`, err.message);
      }
    });

    ws.on('close', () => {
      logger.info(`[Session ${sessionId}] WebSocket closed`);
      pipeline.cleanup();
      sessionManager.removeSession(sessionId);
    });

    ws.on('error', (err) => {
      logger.error(`[Session ${sessionId}] WebSocket error:`, err.message);
      pipeline.cleanup();
      sessionManager.removeSession(sessionId);
    });

    ws.send(JSON.stringify({
      type: 'session.started',
      sessionId,
      timestamp: Date.now()
    }));

    logger.info(`[Session ${sessionId}] Pipeline initialized`);
  } catch (err) {
    logger.error(`[Session ${sessionId}] Init error:`, err.message);
    ws.close(1011, 'Failed to initialize voice pipeline');
  }
});

const twilioMedia = new TwilioMediaHandler(sessionManager);
twilioMedia.registerRoutes(app);
twilioMedia.attachWebSocket(server);

server.listen(PORT, () => {
  logger.info(`Orchestrator running on port ${PORT}`);
});

function gracefulShutdown(signal) {
  logger.info(`[orchestrator] ${signal} received, shutting down...`);
  server.close(() => {
    wss.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
