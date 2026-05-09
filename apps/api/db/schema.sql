create extension if not exists pgcrypto;

-- Tenants
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text,
  plan text not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- API Keys with scopes
create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  key_hash text not null,
  name text not null,
  scopes jsonb not null default '["read", "write"]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_keys_hash on api_keys(key_hash);

-- Users (Phase 4: Auth & RBAC)
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text,
  name text,
  avatar_url text,
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- User-Tenant memberships
create table if not exists user_tenants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  unique(user_id, tenant_id)
);

-- Provider Keys (encrypted storage for STT/LLM/TTS API keys)
create table if not exists provider_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  provider text not null,
  key_type text not null,
  encrypted_value text not null,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_provider_keys_tenant on provider_keys(tenant_id);

-- Agents (Vapi Assistants)
create table if not exists agents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  version integer not null default 1,
  is_default boolean not null default false,
  
  -- Voice Pipeline Config
  stt_provider text not null default 'deepgram',
  stt_model text,
  stt_language text not null default 'bn-BD',
  llm_provider text not null default 'openai',
  llm_model text not null default 'gpt-4o-mini',
  llm_temperature numeric not null default 0.7,
  llm_max_tokens integer not null default 500,
  tts_provider text not null default 'elevenlabs',
  tts_model text,
  voice_id text,
  
  -- Conversation Config
  system_prompt text not null default '',
  first_message text,
  language text not null default 'bn-BD',
  background_denoise_enabled boolean not null default false,
  background_sound_url text,
  
  -- Turn-taking Config
  silence_timeout_ms integer not null default 2000,
  interruption_enabled boolean not null default true,
  interruption_threshold_ms integer not null default 300,
  
  -- Artifact Plan
  recording_enabled boolean not null default true,
  recording_format text not null default 'wav',
  logging_enabled boolean not null default true,
  transcript_enabled boolean not null default true,
  
  -- Metadata
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agents_tenant on agents(tenant_id);
create index if not exists idx_agents_tenant_version on agents(tenant_id, version);

-- Agent Versions (Vapi versioning)
create table if not exists agent_versions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(id) on delete cascade,
  version integer not null,
  config jsonb not null,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_versions_agent on agent_versions(agent_id);

-- Tools (Vapi Tools)
create table if not exists tools (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  type text not null,
  description text,
  config jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tools_tenant on tools(tenant_id);

-- Agent-Tool associations
create table if not exists agent_tools (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(id) on delete cascade,
  tool_id uuid not null references tools(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(agent_id, tool_id)
);

-- Knowledge Bases
create table if not exists knowledge_bases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  provider text not null default 'local',
  config jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_bases_tenant on knowledge_bases(tenant_id);

-- Knowledge Base Files
create table if not exists knowledge_files (
  id uuid primary key default gen_random_uuid(),
  knowledge_base_id uuid not null references knowledge_bases(id) on delete cascade,
  filename text not null,
  content_type text,
  storage_key text not null,
  chunk_count integer not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_files_kb on knowledge_files(knowledge_base_id);

-- Knowledge Embeddings (for RAG)
create table if not exists knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  knowledge_file_id uuid not null references knowledge_files(id) on delete cascade,
  content text not null,
  embedding vector(1536),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_knowledge_chunks_file on knowledge_chunks(knowledge_file_id);

-- Agent-Knowledge Base associations
create table if not exists agent_knowledge_bases (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(id) on delete cascade,
  knowledge_base_id uuid not null references knowledge_bases(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(agent_id, knowledge_base_id)
);

-- Phone Numbers
create table if not exists phone_numbers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  provider text not null default 'twilio',
  phone_number text not null,
  provider_sid text,
  agent_id uuid references agents(id) on delete set null,
  capabilities jsonb not null default '{"voice": true, "sms": true}'::jsonb,
  status text not null default 'active',
  monthly_cost numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_phone_numbers_tenant on phone_numbers(tenant_id);
create index if not exists idx_phone_numbers_agent on phone_numbers(agent_id);

-- Calls
create table if not exists calls (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  phone_number_id uuid references phone_numbers(id) on delete set null,
  direction text not null check (direction in ('inbound', 'outbound')),
  from_number text not null,
  to_number text not null,
  provider_call_id text,
  provider text not null default 'twilio',
  status text not null default 'queued',
  
  -- Call Metrics
  duration_seconds integer not null default 0,
  latency_avg_ms integer,
  latency_p95_ms integer,
  
  -- Artifacts
  recording_url text,
  recording_duration_ms integer,
  log_url text,
  pcap_url text,
  
  -- Cost tracking
  cost numeric not null default 0,
  stt_cost numeric not null default 0,
  llm_cost numeric not null default 0,
  tts_cost numeric not null default 0,
  telephony_cost numeric not null default 0,
  
  -- Variables (extracted during call)
  variables jsonb default '{}'::jsonb,
  
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_calls_tenant on calls(tenant_id);
create index if not exists idx_calls_agent on calls(agent_id);
create index if not exists idx_calls_status on calls(status);
create index if not exists idx_calls_created on calls(created_at desc);

-- Transcripts
create table if not exists transcripts (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references calls(id) on delete cascade,
  speaker text not null check (speaker in ('user', 'assistant', 'system')),
  content text not null,
  language text not null default 'bn-BD',
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  quality_score integer check (quality_score between 1 and 5),
  flagged_reason text,
  qa_reviewed_by text,
  qa_reviewed_at timestamptz
);

create index if not exists idx_transcripts_call on transcripts(call_id);
create index if not exists idx_transcripts_content on transcripts using gin(to_tsvector('english', content));

-- Recordings
create table if not exists recordings (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references calls(id) on delete cascade,
  storage_key text not null,
  storage_provider text not null default 'local',
  duration_seconds integer,
  file_size_bytes bigint,
  created_at timestamptz not null default now()
);

create index if not exists idx_recordings_call on recordings(call_id);

-- Call Audit Logs
create table if not exists call_audit_logs (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references calls(id) on delete cascade,
  tenant_id uuid,
  event_type text not null,
  from_status text,
  to_status text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_call_audit_logs_call_id on call_audit_logs(call_id);
create index if not exists idx_call_audit_logs_tenant_id on call_audit_logs(tenant_id);

-- Webhook Events
create table if not exists webhook_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid,
  event_type text not null,
  provider_event_id text unique,
  payload jsonb not null,
  status text not null default 'received',
  retry_count integer not null default 0,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_webhook_events_provider_id on webhook_events(provider_event_id);
create index if not exists idx_webhook_events_status_retry on webhook_events(status, next_retry_at);

-- Webhook Configs (custom webhooks for events)
create table if not exists webhook_configs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  url text not null,
  events jsonb not null default '[]'::jsonb,
  secret text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_webhook_configs_tenant on webhook_configs(tenant_id);

-- Usage Metering
create table if not exists usage_metering (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  call_id uuid,
  usage_type text not null check (usage_type in ('telephony_minutes', 'stt_characters', 'llm_tokens', 'tts_characters')),
  units numeric not null default 0,
  cost numeric not null default 0,
  period_month text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_metering_tenant_period on usage_metering(tenant_id, period_month);
create index if not exists idx_usage_metering_call_id on usage_metering(call_id);

-- Tenant Settings
create table if not exists tenant_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references tenants(id) on delete cascade,
  data_retention_days integer not null default 90,
  recording_consent_enabled boolean not null default true,
  recording_consent_text text not null default 'This call is being recorded for quality assurance.',
  locale text not null default 'bn-BD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A/B Tests (Phase 3)
create table if not exists ab_tests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  status text not null default 'draft',
  variant_a jsonb not null,
  variant_b jsonb not null,
  traffic_split numeric not null default 0.5,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_ab_tests_tenant on ab_tests(tenant_id);

-- Simulations (Phase 3: Testing)
create table if not exists simulations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  target_agent_id uuid references agents(id) on delete set null,
  target_type text not null default 'assistant',
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_simulations_tenant on simulations(tenant_id);

-- Simulation Scenarios
create table if not exists simulation_scenarios (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references simulations(id) on delete cascade,
  name text not null,
  personality_prompt text not null,
  instructions text,
  transport_mode text not null default 'chat',
  created_at timestamptz not null default now()
);

create index if not exists idx_scenarios_simulation on simulation_scenarios(simulation_id);

-- Simulation Evaluations
create table if not exists simulation_evaluations (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references simulation_scenarios(id) on delete cascade,
  field_path text not null,
  comparator text not null,
  expected_value text,
  required boolean not null default true
);

create index if not exists idx_evaluations_scenario on simulation_evaluations(scenario_id);

-- Simulation Runs
create table if not exists simulation_runs (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references simulations(id) on delete cascade,
  scenario_id uuid not null references simulation_scenarios(id) on delete cascade,
  call_id uuid references calls(id) on delete set null,
  status text not null default 'pending',
  result jsonb,
  passed boolean,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_runs_simulation on simulation_runs(simulation_id);

-- Monitors (Phase 3: Observability)
create table if not exists monitors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  category text not null default 'technical',
  targets jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_monitors_tenant on monitors(tenant_id);

-- Monitor Triggers
create table if not exists monitor_triggers (
  id uuid primary key default gen_random_uuid(),
  monitor_id uuid not null references monitors(id) on delete cascade,
  insight_query jsonb not null,
  severity text not null default 'error',
  comparator text not null,
  threshold_value numeric not null,
  check_frequency text not null default '1h',
  notifiers_enabled boolean not null default true,
  notifier_ids jsonb default '[]'::jsonb
);

create index if not exists idx_triggers_monitor on monitor_triggers(monitor_id);

-- Notifiers
create table if not exists notifiers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  type text not null,
  config jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifiers_tenant on notifiers(tenant_id);

-- Issues
create table if not exists issues (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  monitor_id uuid references monitors(id) on delete set null,
  trigger_id uuid references monitor_triggers(id) on delete set null,
  severity text not null,
  status text not null default 'new',
  title text,
  description text,
  resolution text,
  affected_calls jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_issues_tenant on issues(tenant_id);
create index if not exists idx_issues_status on issues(status);

-- Tenancy columns on existing tables
alter table agents add column if not exists tenant_id uuid references tenants(id) on delete cascade;
alter table calls add column if not exists tenant_id uuid references tenants(id) on delete cascade;

-- Agent-Tools migration (for backward compatibility)
alter table agents add column if not exists tools jsonb default '[]'::jsonb;
alter table agents add column if not exists knowledge_bases jsonb default '[]'::jsonb;

-- A/B test tracking on calls
alter table calls add column if not exists ab_test_id uuid references ab_tests(id) on delete set null;
alter table calls add column if not exists variant text check (variant in ('a', 'b'));

-- Refresh tokens for auth
create table if not exists refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_refresh_tokens_user on refresh_tokens(user_id);
create index if not exists idx_refresh_tokens_token on refresh_tokens(token);

-- Password reset tokens
create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_password_resets_user on password_resets(user_id);
create index if not exists idx_password_resets_token on password_resets(token);

-- Audit logs
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  action text not null,
  resource text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_tenant on audit_logs(tenant_id);
create index if not exists idx_audit_logs_created on audit_logs(created_at desc);

-- Squads (multi-agent handoffs)
create table if not exists squads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  routing_strategy text not null default 'round_robin',
  fallback_agent_id uuid references agents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_squads_tenant on squads(tenant_id);

-- Squad members
create table if not exists squad_members (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references squads(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  priority integer not null default 0,
  condition_expression text,
  created_at timestamptz not null default now(),
  unique(squad_id, agent_id)
);

create index if not exists idx_squad_members_squad on squad_members(squad_id);

-- Billing customers
create table if not exists billing_customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references tenants(id) on delete cascade,
  stripe_customer_id text unique,
  email text,
  name text,
  created_at timestamptz not null default now()
);

-- Billing subscriptions
create table if not exists billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  stripe_subscription_id text unique,
  status text not null default 'inactive',
  price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_billing_subscriptions_tenant on billing_subscriptions(tenant_id);

-- Consent records
create table if not exists consent_records (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references calls(id) on delete cascade,
  consent_given boolean not null,
  consent_type text not null default 'verbal',
  consent_timestamp timestamptz not null default now()
);

create index if not exists idx_consent_records_call on consent_records(call_id);

-- IP blocks for security
create table if not exists ip_blocks (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null unique,
  reason text,
  blocked_by uuid references users(id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_ip_blocks_ip on ip_blocks(ip_address);

-- CRM Integrations (Salesforce, HubSpot, etc.)
create table if not exists crm_integrations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  provider text not null,
  name text not null,
  credentials jsonb not null default '{}',
  config jsonb not null default '{}',
  status text not null default 'disconnected',
  last_sync_at timestamptz,
  last_sync_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(tenant_id, provider)
);

create index if not exists idx_crm_integrations_tenant on crm_integrations(tenant_id);

-- CRM sync logs
create table if not exists crm_sync_logs (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references crm_integrations(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  sync_type text not null,
  direction text not null default 'import',
  status text not null default 'running',
  records_processed integer not null default 0,
  records_failed integer not null default 0,
  error_details jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_crm_sync_logs_integration on crm_sync_logs(integration_id);

-- Structured output schemas (JSON Schema for LLM data extraction)
create table if not exists structured_output_schemas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  json_schema jsonb not null,
  llm_provider text,
  llm_model text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_structured_output_schemas_tenant on structured_output_schemas(tenant_id);

-- Structured output extraction results
create table if not exists structured_output_results (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  schema_id uuid not null references structured_output_schemas(id) on delete cascade,
  call_id uuid references calls(id) on delete set null,
  input_text text,
  output jsonb,
  raw_llm_response text,
  status text not null default 'pending',
  error text,
  processing_time_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_structured_output_results_tenant on structured_output_results(tenant_id);
create index if not exists idx_structured_output_results_schema on structured_output_results(schema_id);
create index if not exists idx_structured_output_results_call on structured_output_results(call_id);

-- Call analysis (summaries, sentiment, etc.)
alter table calls add column if not exists summary text;
alter table calls add column if not exists sentiment_score numeric;
alter table calls add column if not exists sentiment_label text;
alter table calls add column if not exists ended_reason text;
alter table calls add column if not exists voicemail_detected boolean not null default false;
alter table calls add column if not exists duration_seconds integer;
alter table calls add column if not exists cost numeric(10,6);
alter table calls add column if not exists cost_breakdown jsonb;

-- Campaigns (batch outbound calling)
create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  description text,
  agent_id uuid references agents(id) on delete set null,
  squad_id uuid references squads(id) on delete set null,
  status text not null default 'draft',
  schedule_type text not null default 'immediate',
  scheduled_at timestamptz,
  daily_limit integer not null default 100,
  daily_called integer not null default 0,
  call_window_start text not null default '09:00',
  call_window_end text not null default '21:00',
  timezone text not null default 'Asia/Dhaka',
  dnc_listed jsonb not null default '[]',
  max_retries integer not null default 2,
  retry_delay_minutes integer not null default 60,
  total_contacts integer not null default 0,
  total_called integer not null default 0,
  total_connected integer not null default 0,
  total_completed integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaigns_tenant on campaigns(tenant_id);
create index if not exists idx_campaigns_status on campaigns(status);

-- Campaign contacts
create table if not exists campaign_contacts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  phone text not null,
  name text,
  metadata jsonb not null default '{}',
  status text not null default 'pending',
  call_id uuid references calls(id) on delete set null,
  attempted_at timestamptz,
  called_at timestamptz,
  connected_at timestamptz,
  completed_at timestamptz,
  attempt_count integer not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);

create index if not exists idx_campaign_contacts_campaign on campaign_contacts(campaign_id);
create index if not exists idx_campaign_contacts_status on campaign_contacts(status);
