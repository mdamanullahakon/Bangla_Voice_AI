🚀 Bangla Voice AI Platform

A production-ready AI Voice Automation SaaS inspired by Vapi.ai, built for real-time voice calls, AI agents, and business automation — optimized for Bangladesh telephony and global scale.

🌟 Overview

Bangla Voice AI enables you to build, deploy, and scale intelligent voice agents that can:

Handle real-time phone conversations
Integrate with business APIs (CRM, SMS, etc.)
Use AI (LLM + STT + TTS) for natural speech
Run multi-tenant SaaS workloads
Monitor, analyze, and optimize call performance
🏗️ Architecture
apps/
 ├── api/           → REST API (Express.js)
 ├── orchestrator/  → WebSocket Voice Pipeline (STT → LLM → TTS)
 └── dashboard/     → React Admin Panel

packages/
 └── cli/           → CLI Tool (bvai)

deploy/
 ├── nginx.conf
 ├── docker-compose.prod.yml
 └── ecosystem.config.js
⚡ Core Features
🎙️ Voice AI Engine
Real-time STT → LLM → TTS pipeline
Turn-taking & interruption handling
Multi-provider AI support:
OpenAI / Anthropic / Google (LLM)
Deepgram / Gladia (STT)
ElevenLabs / PlayHT / Cartesia (TTS)
📞 Telephony System
Twilio inbound & outbound calls
Number management
Call recording & playback
Webhook-driven call lifecycle
🤖 AI Agents
Custom AI assistant builder
Tool calling (API, SMS, DTMF, Transfer, Knowledge Search)
Prompt + voice + behavior configuration
Agent versioning & rollback
🧠 Knowledge & RAG
File-based knowledge base
Vector search (RAG)
Agent-linked knowledge sources
👥 Multi-Agent System
Squads (multi-agent routing)
Smart agent handoffs
Priority + conditional routing
🧪 Testing & Simulation
AI-driven call simulation
Scenario testing
Evaluation scoring system
📊 Analytics & Monitoring
Call analytics dashboard
Real-time SSE updates
Monitoring alerts & issue tracking
Usage metering & billing
🔐 Security & Compliance
JWT authentication
Multi-tenant isolation
Rate limiting & API keys
Webhook signature verification
Recording consent system
Audit logs
🖥️ Dashboard Features
Real-time call monitoring
Agent management UI
Billing & usage analytics
Interactive charts (calls, duration, cost)
Dark/Light mode
SSE live updates
⚙️ Tech Stack
Frontend
React.js
Zustand (State Management)
Recharts (Analytics)
CSS Variables (Theming)
Backend
Node.js + Express.js
PostgreSQL
WebSocket (Realtime Engine)
Winston (Logging)
AI & Voice
OpenAI / Anthropic / Google (LLMs)
Deepgram / Gladia (STT)
ElevenLabs / PlayHT / Cartesia (TTS)
Infrastructure
Docker
Nginx
PM2
AWS S3 / Cloudflare R2
DevOps
GitHub Actions (CI/CD)
k6 (Load Testing)
🚀 Quick Start
1. Clone Project
git clone <repo-url>
cd bangla-voice-ai
npm install
2. Setup Environment
cp apps/api/.env.example apps/api/.env

Add required keys:

DATABASE_URL=postgresql://postgres:postgres@localhost:5432/bangla_voice_ai
JWT_SECRET=your-secret

OPENAI_API_KEY=xxx
DEEPGRAM_API_KEY=xxx
ELEVENLABS_API_KEY=xxx
TWILIO_ACCOUNT_SID=xxx
TWILIO_AUTH_TOKEN=xxx

AWS_ACCESS_KEY_ID=xxx
AWS_SECRET_ACCESS_KEY=xxx
AWS_REGION=us-east-1
RECORDINGS_BUCKET=voice-recordings

RESEND_API_KEY=xxx
3. Run with Docker
docker compose up -d
4. Run Locally
# API
npm run dev:api

# Voice Orchestrator
npm run dev:orchestrator

# Dashboard
npm run dev:dashboard
🌐 Access
Dashboard: http://localhost:5173
API: http://localhost:4000
Health: http://localhost:4000/health
📡 CLI Tool
npm run cli -- init
npm run cli -- create-agent
npm run cli -- test-call
npm run cli -- health
npm run cli -- deploy
📦 API Highlights
Auth
/v1/auth/signup
/v1/auth/login
/v1/auth/me
Agents
/v1/agents
/v1/agents/:id/versions
Calls
/v1/calls
/v1/recordings
Analytics
/v1/analytics/timeseries
/v1/analytics/summary
Real-time
/v1/events (SSE stream)
🚀 Deployment
Docker (Production)
docker compose -f deploy/docker-compose.prod.yml up -d
PM2 (VPS)
npm run deploy:pm2
Nginx + SSL
Configure nginx.conf
Add domain
Run Certbot for HTTPS
📊 Project Status
Module	Status
Voice Pipeline	✅ Complete
Agents System	✅ Complete
Telephony	✅ Complete
Dashboard	✅ Complete
Auth System	✅ Complete
Billing	✅ Complete
Monitoring	✅ Complete
CI/CD	✅ Complete
CLI Tool	✅ Complete
Production Deploy	✅ Complete
🧠 System Design Strength
Microservice-ready architecture
Event-driven voice pipeline
Scalable WebSocket orchestrator
Multi-tenant SaaS design
Production-grade security layers
📜 License

Private Project — All rights reserved

⭐ Summary

A full AI Voice SaaS Platform that can:

Replace call centers, automate customer support, and power intelligent voice agents at scale.