# 30-Day Execution Plan (Bangla)

## Goal

- 30 দিনের মধ্যে production-ready Vapi-style Bangla voice MVP launch

## Week 1 ✅

- [x] Monorepo setup
- [x] API foundation (agents, calls, webhooks, transcripts)
- [x] AWS base infra প্রস্তুতি
- [x] STT/TTS/LLM provider benchmark (Bangla quality)
- [x] Bangladesh mobile number normalization
- [x] Twilio outbound integration
- [x] Dashboard (basic)
- [x] Tenant isolation with scoped API keys
- [x] Webhook idempotency and retry
- [x] Billing/usage metering
- [x] Monitoring and readiness checks
- [x] Settings and secrets audit

## Week 2 ✅

- [x] Inbound + outbound telephony flow with orchestrator
- [x] Realtime orchestration service (WebSocket STT→LLM→TTS pipeline)
- [x] Agent config and prompt manager (full Vapi-style config)
- [x] Turn-taking and interruption handling
- [x] Twilio media stream integration
- [x] Tool calling system (API Request, Transfer, End Call, SMS, DTMF, Knowledge Search)
- [x] Knowledge bases with RAG query tool
- [x] Phone number management (buy/assign via Twilio)

## Week 3 ✅

- [x] Dashboard rebuilt (9 pages: Overview, Assistants, Phone Numbers, Calls, Tools, Knowledge, Simulations, Monitors, Settings)
- [x] Landing page (home page with features, pricing, use cases)
- [x] Webhook/tools integration (CRM/order API)
- [x] Simulations framework (scenarios, AI testers, evaluation)
- [x] Monitoring with alerts and notifiers
- [x] Issues tracking
- [x] Rate limiting and error handling middleware
- [x] Docker deployment support

## Week 4 (Current)

- [ ] User authentication and RBAC
- [ ] SSO/OAuth integration
- [ ] Recording system (S3/GCS storage, playback)
- [ ] Consent flows for recording
- [ ] Data retention and auto-cleanup
- [ ] A/B testing system
- [ ] Squads (multi-assistant handoffs)
- [ ] Agent versioning
- [ ] CLI tool
- [ ] Load testing
- [ ] CI/CD pipeline
- [ ] Pilot launch with 1-2 customers

## Daily Work Rhythm

- 2 hours: implementation
- 1 hour: integration test calls
- 1 hour: bug fixes
- 30 minutes: business rules update and next-day planning
