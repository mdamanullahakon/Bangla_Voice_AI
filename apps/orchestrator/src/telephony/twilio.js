import { WebSocketServer } from 'ws';
import { VoicePipeline } from '../pipeline.js';

export class TwilioMediaHandler {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.mediaStreams = new Map();
    this.wss = null;
  }

  registerRoutes(app) {
    app.post('/v1/telephony/twilio/connect', (req, res) => {
      this.handleConnect(req, res);
    });
  }

  attachWebSocket(server) {
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(request.url, `http://${request.headers.host}`).pathname;
      if (pathname.startsWith('/v1/telephony/twilio/stream/')) {
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          const callSid = pathname.split('/').pop();
          this.wss.emit('connection', ws, request);
          this.handleMediaStream(ws, callSid);
        });
      }
    });
  }

  handleConnect(req, res) {
    const { CallSid, From, To } = req.body;
    const agentId = req.body.agentId || req.query.agentId || '';
    const tenantId = req.body.tenantId || req.query.tenantId || '';

    const host = process.env.PUBLIC_HOST || req.headers.host;
    const protocol = process.env.NODE_ENV === 'production' ? 'wss' : 'ws';

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>This call may be recorded for quality purposes.</Say>
  <Connect>
    <Stream url="${protocol}://${host}/v1/telephony/twilio/stream/${CallSid}">
      <Parameter name="agentId" value="${agentId}" />
      <Parameter name="tenantId" value="${tenantId}" />
    </Stream>
  </Connect>
</Response>`;

    res.set('Content-Type', 'text/xml');
    res.send(twiml);
  }

  handleMediaStream(ws, callSid) {
    logger.info(`[Twilio WS ${callSid}] Media stream connected`);

    let sessionId = null;
    let streamSid = null;
    let pipeline = null;

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());

        switch (message.event) {
          case 'start': {
            streamSid = message.start.streamSid;
            sessionId = `twilio-${callSid}`;

            const params = message.start.customParameters || {};
            const agentId = params.agentId || 'default';
            const tenantId = params.tenantId || 'default';

            logger.info(`[Twilio ${callSid}] Stream started: ${streamSid}, agent=${agentId}, tenant=${tenantId}`);

            if (!pipeline) {
              pipeline = new VoicePipeline({
                sessionId,
                agentId,
                tenantId,
                sessionManager: this.sessionManager
              });

              try {
                await pipeline.initialize();
                logger.info(`[Twilio ${callSid}] VoicePipeline initialized`);
              } catch (err) {
                logger.error(`[Twilio ${callSid}] Pipeline init failed:`, err.message);
                pipeline = null;
              }
            }
            break;
          }

          case 'media':
            if (!pipeline || !message.media?.payload) return;

            const mediaPayload = message.media.payload;
            const pcmBuffer = this.mulawToPcm(mediaPayload);

            const audioBase64 = pcmBuffer.toString('base64');
            await pipeline.handleAudioInput(audioBase64, this.createTwilioWsAdapter(ws));
            break;

          case 'stop':
            logger.info(`[Twilio ${callSid}] Stream stopped`);
            if (pipeline) {
              pipeline.cleanup();
              pipeline = null;
            }
            break;

          default:
            break;
        }
      } catch (err) {
        logger.error(`[Twilio ${callSid}] Message error:`, err.message);
      }
    });

    ws.on('close', () => {
      logger.info(`[Twilio ${callSid}] WebSocket closed`);
      if (pipeline) {
        pipeline.cleanup();
        pipeline = null;
      }
      this.mediaStreams.delete(callSid);
    });

    ws.on('error', (err) => {
      logger.error(`[Twilio ${callSid}] WebSocket error:`, err.message);
    });

    this.mediaStreams.set(callSid, { ws, streamSid, sessionId });
  }

  createTwilioWsAdapter(ws) {
    const self = this;
    return {
      get readyState() { return ws.readyState; },
      send(data) {
        try {
          const parsed = typeof data === 'string' ? JSON.parse(data) : data;
          if (parsed && parsed.type === 'audio' && parsed.audio) {
            self.sendAudioToTwilio(ws, parsed.audio);
            return;
          }
        } catch {}
        ws.send(data);
      },
      close: (...args) => ws.close(...args),
      on: (event, handler) => ws.on(event, handler),
      addEventListener: (event, handler) => ws.addEventListener(event, handler)
    };
  }

  async sendAudioToTwilio(ws, audioBase64) {
    if (!ws || ws.readyState !== 1) return;

    const pcmBuffer = Buffer.from(audioBase64, 'base64');
    const mulawPayload = this.pcmToMulaw(pcmBuffer);

    ws.send(JSON.stringify({
      event: 'media',
      media: {
        payload: mulawPayload.toString('base64')
      }
    }));
  }

  mulawToPcm(base64Payload) {
    const mulaw = Buffer.from(base64Payload, 'base64');
    const pcm = Buffer.alloc(mulaw.length * 2);

    for (let i = 0; i < mulaw.length; i++) {
      const sample = this.decodeULaw(mulaw[i]);
      pcm.writeInt16LE(sample, i * 2);
    }

    return pcm;
  }

  pcmToMulaw(pcmBuffer) {
    const mulaw = Buffer.alloc(pcmBuffer.length / 2);

    for (let i = 0; i < pcmBuffer.length; i += 2) {
      const sample = pcmBuffer.readInt16LE(i);
      mulaw[i / 2] = this.encodeULaw(sample);
    }

    return mulaw;
  }

  decodeULaw(uLawSample) {
    const ULAW_BIAS = 0x84;
    const sign = (uLawSample & 0x80) !== 0 ? -1 : 1;
    const exponent = (uLawSample >> 4) & 0x07;
    const mantissa = uLawSample & 0x0F;
    let sample = (0x10 | mantissa) << (exponent + 3);

    return sign * (sample - ULAW_BIAS);
  }

  encodeULaw(pcmSample) {
    const ULAW_BIAS = 0x84;
    const sign = pcmSample < 0 ? 0x80 : 0x00;
    let sample = Math.abs(pcmSample) + ULAW_BIAS;

    if (sample > 0x7FFF) sample = 0x7FFF;

    let exponent = 7;
    const expMask = [0x4000, 0x2000, 0x1000, 0x800, 0x400, 0x200, 0x100];
    for (const mask of expMask) {
      if (sample & mask) break;
      exponent--;
    }

    const mantissa = (sample >> (exponent + 3)) & 0x0F;
    return ~(sign | (exponent << 4) | mantissa);
  }
}
