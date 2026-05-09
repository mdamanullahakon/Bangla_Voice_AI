# Bangla Voice AI Platform

Production-ready AI-powered voice automation platform built for real-time phone conversations, customer support, business automation, and Bangladesh-focused telephony workflows.

## Overview

A Vapi.ai-style SaaS platform for building, deploying, and managing AI voice agents with full multi-tenancy, authentication, billing, monitoring, and production deployment support.

## Architecture

```
bangla-voice-ai/
├── apps/
│   ├── api/              # Express.js backend (REST API)
│   ├── orchestrator/     # WebSocket voice pipeline (STT→LLM→TTS)
│   └── dashboard/        # React admin dashboard
├── packages/
│   └── cli/              # Command-line tool (bvai)
├── deploy/
│   ├── nginx.conf        # Production reverse proxy
│   ├── ecosystem.config.js  # PM2 process manager
│   └── docker-compose.prod.yml  # Production Docker
├── tests/
│   └── load/             # k6 load testing scripts
├── .github/workflows/
│   ├── ci.yml            # CI pipeline (test + build)
│   └── deploy.yml        # CD pipeline (auto-deploy)
├── docker-compose.yml    # Development Docker
└── package.json          # Monorepo root
```

## Features

### Core Voice Pipeline
- Real-time STT→LLM→TTS pipeline via WebSocket
- Multi-provider support (Deepgram/Gladia STT, OpenAI/Anthropic/Google LLM, ElevenLabs/PlayHT/Cartesia TTS)
- Turn-taking detection with interruption support
- Twilio telephony integration (inbound + outbound)

### Agent Management
- Create/configure voice agents with custom prompts, voices, and languages
- Tool calling (API requests, call transfer, SMS, DTMF, knowledge search)
- Knowledge base with RAG (Retrieval-Augmented Generation)
- Agent versioning with draft/publish/rollback
- A/B testing for agent variants

### Multi-Agent Squads
- Assistant-to-assistant handoffs
- Priority-based and round-robin routing
- Conditional routing rules
- Fallback agent configuration

### User Authentication & Authorization
- Email/password signup and login
- JWT with refresh tokens
- httpOnly cookie-based auth
- RBAC (admin/member roles)
- Multi-tenant workspace support
- Password reset flow

### Billing & Subscriptions
- Stripe integration for payments
- Subscription management
- Usage metering and cost tracking
- Invoice generation

### Monitoring & Observability
- Winston centralized logging
- Request tracing
- Call audit logs
- Monitoring with alert triggers
- Slack/email/webhook notifiers

### Security
- Helmet security headers
- Rate limiting (global + per-route)
- IP blocking system
- Webhook signature validation
- CSRF protection
- Audit logging for all actions

### Compliance
- Regional consent rules (BD, US, UK, EU, IN, AU)
- Recording consent configuration
- Opt-in recording flow

### Storage
- AWS S3 / Cloudflare R2 for call recordings
- Signed URL generation for playback
- Knowledge base file storage

### Dashboard
- Dark/light mode toggle
- User profile and logout
- Real-time call monitoring
- Agent management UI
- Billing and usage analytics
- Interactive charts (call volume, duration trends, cost tracking, status distribution)
- Server-Sent Events for real-time updates
- Responsive mobile design

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 16
- Docker (optional)

### 1. Clone and Install
```bash
git clone <repo-url>
cd bangla-voice-ai
npm install
```

### 2. Configure Environment
```bash
cp apps/api/.env.example apps/api/.env
# Edit .env with your API keys
```

Required environment variables:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/bangla_voice_ai
JWT_SECRET=your-secret-key
OPENAI_API_KEY=sk-...
DEEPGRAM_API_KEY=...
ELEVENLABS_API_KEY=...
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
RESEND_API_KEY=re_...          # For password reset emails (optional, falls back to console)
EMAIL_FROM=noreply@yourdomain.com
AWS_ACCESS_KEY_ID=...           # For S3 recordings storage
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1
RECORDINGS_BUCKET=bangla-voice-recordings
```

### 3. Run with Docker
```bash
docker compose up -d
```

### 4. Run Locally
```bash
# Terminal 1: API
npm run dev:api

# Terminal 2: Orchestrator
npm run dev:orchestrator

# Terminal 3: Dashboard
npm run dev:dashboard
```

### 5. Access
- Dashboard: http://localhost:5173
- API: http://localhost:4000
- Health: http://localhost:4000/health

## CLI Tool

```bash
npm run cli -- init          # Initialize new project
npm run cli -- create-agent  # Create a voice agent
npm run cli -- test-call     # Make a test call
npm run cli -- health        # Check platform health
npm run cli -- migrate-db    # Run database migrations
npm run cli -- deploy        # Deploy to production
```

## API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/auth/signup` | Create account |
| POST | `/v1/auth/login` | Login |
| POST | `/v1/auth/logout` | Logout |
| POST | `/v1/auth/refresh` | Refresh token |
| POST | `/v1/auth/forgot-password` | Request password reset |
| POST | `/v1/auth/reset-password` | Reset password |
| GET | `/v1/auth/me` | Get current user |

### Agents
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/agents` | List agents |
| POST | `/v1/agents` | Create agent |
| GET | `/v1/agents/:id` | Get agent |
| PUT | `/v1/agents/:id` | Update agent |
| DELETE | `/v1/agents/:id` | Delete agent |

### Agent Versions
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/agents/:id/versions` | Create version |
| GET | `/v1/agents/:id/versions` | List versions |
| POST | `/v1/agents/:id/versions/:v/publish` | Publish version |
| POST | `/v1/agents/:id/rollback` | Rollback to version |
| GET | `/v1/agents/:id/versions/compare?a=1&b=2` | Compare versions |

### Squads
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/squads` | Create squad |
| GET | `/v1/squads` | List squads |
| GET | `/v1/squads/:id` | Get squad with members |
| PUT | `/v1/squads/:id` | Update squad |
| DELETE | `/v1/squads/:id` | Delete squad |
| POST | `/v1/squads/:id/members` | Add member |
| POST | `/v1/squads/:id/next-agent` | Get next agent in routing |

### A/B Testing
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/ab-tests` | Create test |
| GET | `/v1/ab-tests` | List tests |
| GET | `/v1/ab-tests/:id/results` | Get results |
| POST | `/v1/ab-tests/:id/start` | Start test |
| POST | `/v1/ab-tests/:id/stop` | Stop test |
| POST | `/v1/ab-tests/:id/assign` | Assign variant |

### Recordings
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/recordings/:callId` | Upload recording |
| GET | `/v1/recordings/:callId` | List recordings |
| GET | `/v1/recordings/:callId/playback` | Get playback URL |

### Billing
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/billing/usage` | Get usage summary |
| POST | `/v1/billing/stripe/subscribe` | Create subscription |
| POST | `/v1/billing/stripe/checkout` | Create checkout session |
| POST | `/v1/billing/stripe/cancel` | Cancel subscription |

### Health
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Service health |
| GET | `/v1/health/providers` | Provider health check |
| GET | `/v1/readiness` | Readiness report |

### Analytics
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/analytics/timeseries?days=7` | Time-series call data (charts) |
| GET | `/v1/analytics/summary` | Overall call statistics |

### Real-time Events (SSE)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/events` | Server-Sent Events stream |

## Deployment

### Docker Compose (Production)
```bash
docker compose -f deploy/docker-compose.prod.yml up -d
```

### PM2 (VPS)
```bash
npm run deploy:pm2
```

### Nginx
1. Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/`
2. Update `your-domain.com` with your domain
3. Set up SSL with Let's Encrypt
4. Enable the site: `ln -s /etc/nginx/sites-available/nginx.conf /etc/nginx/sites-enabled/`

### Platform Targets
- **Railway**: Connect repo, add env vars, deploy
- **Render**: New Web Service, connect repo, add env vars
- **AWS EC2**: SSH into instance, clone repo, run `docker compose -f deploy/docker-compose.prod.yml up -d`

## Testing

```bash
# Unit + API tests
npm test

# Coverage report
npm run test:coverage

# Load testing (requires k6)
npm run load-test
npm run load-test:ws
```

## Project Status

| Feature | Status |
|---------|--------|
| Voice Pipeline (STT→LLM→TTS) | ✅ Complete |
| Agent Management | ✅ Complete |
| Tool Calling | ✅ Complete |
| Knowledge Base + RAG | ✅ Complete |
| Phone Number Management | ✅ Complete |
| User Authentication | ✅ Complete |
| Multi-tenant Support | ✅ Complete |
| Squads (Multi-agent) | ✅ Complete |
| A/B Testing | ✅ Complete |
| Agent Versioning | ✅ Complete |
| Recording Storage (S3) | ✅ Complete |
| Consent Flow | ✅ Complete |
| Stripe Billing | ✅ Complete |
| CI/CD Pipeline | ✅ Complete |
| CLI Tool | ✅ Complete |
| Load Testing | ✅ Complete |
| Security Hardening | ✅ Complete |
| Observability/Logging | ✅ Complete |
| Dashboard (Dark/Light) | ✅ Complete |
| Dashboard Analytics Charts | ✅ Complete |
| Email Service (Resend) | ✅ Complete |
| AWS SDK v3 Migration | ✅ Complete |
| SSE Real-time Updates | ✅ Complete |
| Production Deployment | ✅ Complete |

## Tech Stack

- **Frontend**: React, Zustand (state), Recharts (charts), CSS Variables (theming)
- **Backend**: Express.js, PostgreSQL, Winston (logging), AWS SDK v3
- **AI**: OpenAI (LLM), Deepgram (STT), ElevenLabs (TTS)
- **Telephony**: Twilio
- **Payments**: Stripe
- **Email**: Resend (password reset, notifications)
- **Storage**: AWS S3 / Cloudflare R2
- **Infrastructure**: Docker, Nginx, PM2, GitHub Actions
- **Testing**: Jest, Supertest, k6

## License

Private - All rights reserved
#   B a n g l a _ V o i c e _ A I  
 #   B a n g l a _ V o i c e _ A I  
 