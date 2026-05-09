const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

function getRuntimeConfig() {
  try {
    return JSON.parse(localStorage.getItem("bvai_runtime_config_v1") || "{}");
  } catch {
    return {};
  }
}

function setRuntimeConfig(config) {
  localStorage.setItem("bvai_runtime_config_v1", JSON.stringify(config));
}

let cachedToken = null;
export function setCachedToken(token) {
  cachedToken = token;
}

async function api(path, opts = {}) {
  const cfg = opts.config || getRuntimeConfig();
  const base = cfg.apiBase || API_BASE;
  const token = cfg.token || cachedToken || (window.__authStore ? window.__authStore.getState().accessToken : null);

  const reqHeaders = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (token) {
    reqHeaders["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${base}${path}`, {
    ...opts,
    credentials: "include",
    headers: reqHeaders
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "API error");
  }
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  return JSON.parse(text);
}

export { getRuntimeConfig, setRuntimeConfig };

export async function fetchHealth(cfg) {
  return api("/health", { config: cfg });
}

export async function fetchReadinessReport(cfg) {
  return api("/v1/readiness", { config: cfg });
}

// Agents
export async function fetchAgents(cfg) {
  const res = await api("/v1/agents", { config: cfg });
  return res.items || [];
}

export async function createAgent(data, cfg) {
  return api("/v1/agents", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateAgent(id, data, cfg) {
  return api(`/v1/agents/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteAgent(id, cfg) {
  return api(`/v1/agents/${id}`, { method: "DELETE", config: cfg });
}

export async function fetchAgentTools(agentId, cfg) {
  const res = await api(`/v1/agents/${agentId}/tools`, { config: cfg });
  return res.items || [];
}

export async function fetchAgentKnowledgeBases(agentId, cfg) {
  const res = await api(`/v1/agents/${agentId}/knowledge-bases`, { config: cfg });
  return res.items || [];
}

// Calls
export async function fetchCalls(cfg) {
  const res = await api("/v1/calls", { config: cfg });
  return res.items || [];
}

export async function createOutboundCall(data, cfg) {
  return api("/v1/calls/outbound", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function fetchCallTranscripts(callId, cfg) {
  const res = await api(`/v1/calls/${callId}/transcripts`, { config: cfg });
  return res.items || [];
}

export async function fetchCallAudit(callId, cfg) {
  const res = await api(`/v1/calls/${callId}/audit`, { config: cfg });
  return res.items || [];
}

// Transcripts
export async function fetchTranscripts(cfg) {
  const res = await api("/v1/transcripts", { config: cfg });
  return res.items || [];
}

export async function exportTranscripts(cfg) {
  return api("/v1/transcripts/export", { config: cfg });
}

// Tools
export async function fetchTools(cfg) {
  const res = await api("/v1/tools", { config: cfg });
  return res.items || [];
}

export async function createTool(data, cfg) {
  return api("/v1/tools", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateTool(id, data, cfg) {
  return api(`/v1/tools/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteTool(id, cfg) {
  return api(`/v1/tools/${id}`, { method: "DELETE", config: cfg });
}

export async function assignToolToAgent(agentId, toolId, cfg) {
  return api(`/v1/tools/agents/${agentId}/assign`, { method: "POST", body: JSON.stringify({ toolId }), config: cfg });
}

// Knowledge Bases
export async function fetchKnowledgeBases(cfg) {
  const res = await api("/v1/knowledge/bases", { config: cfg });
  return res.items || [];
}

export async function createKnowledgeBase(data, cfg) {
  return api("/v1/knowledge/bases", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateKnowledgeBase(id, data, cfg) {
  return api(`/v1/knowledge/bases/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteKnowledgeBase(id, cfg) {
  return api(`/v1/knowledge/bases/${id}`, { method: "DELETE", config: cfg });
}

export async function fetchKnowledgeFiles(kbId, cfg) {
  const res = await api(`/v1/knowledge/bases/${kbId}/files`, { config: cfg });
  return res.items || [];
}

export async function addKnowledgeFile(kbId, data, cfg) {
  return api(`/v1/knowledge/bases/${kbId}/files`, { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function assignKnowledgeBaseToAgent(agentId, kbId, cfg) {
  return api(`/v1/knowledge/agents/${agentId}/assign`, { method: "POST", body: JSON.stringify({ knowledgeBaseId: kbId }), config: cfg });
}

// Phone Numbers
export async function fetchPhoneNumbers(cfg) {
  const res = await api("/v1/phone-numbers", { config: cfg });
  return res.items || [];
}

export async function createPhoneNumber(data, cfg) {
  return api("/v1/phone-numbers", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function buyPhoneNumber(data, cfg) {
  return api("/v1/phone-numbers/buy", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function assignPhoneNumberAgent(phoneId, agentId, cfg) {
  return api(`/v1/phone-numbers/${phoneId}/assign-agent`, { method: "POST", body: JSON.stringify({ agentId }), config: cfg });
}

export async function deletePhoneNumber(id, cfg) {
  return api(`/v1/phone-numbers/${id}`, { method: "DELETE", config: cfg });
}

// Simulations
export async function fetchSimulations(cfg) {
  const res = await api("/v1/simulations", { config: cfg });
  return res.items || [];
}

export async function createSimulation(data, cfg) {
  return api("/v1/simulations", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function createSimulationScenario(simId, data, cfg) {
  return api(`/v1/simulations/${simId}/scenarios`, { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function runSimulation(simId, data, cfg) {
  return api(`/v1/simulations/${simId}/run`, { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function fetchSimulationRuns(cfg) {
  const res = await api("/v1/simulations/runs", { config: cfg });
  return res.items || [];
}

// Monitors
export async function fetchMonitors(cfg) {
  const res = await api("/v1/monitors", { config: cfg });
  return res.items || [];
}

export async function createMonitor(data, cfg) {
  return api("/v1/monitors", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function fetchNotifiers(cfg) {
  const res = await api("/v1/monitors/notifiers", { config: cfg });
  return res.items || [];
}

export async function createNotifier(data, cfg) {
  return api("/v1/monitors/notifiers", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function fetchIssues(cfg) {
  const res = await api("/v1/monitors/issues", { config: cfg });
  return res.items || [];
}

export async function fetchMonitorMetrics(cfg) {
  return api("/v1/monitors/metrics", { config: cfg });
}

// Monitoring & Settings
export async function fetchMonitoringMetrics(cfg) {
  return api("/v1/monitoring/metrics", { config: cfg });
}

export async function fetchSettings(cfg) {
  return api("/v1/settings", { config: cfg });
}

export async function updateSettings(cfg, data) {
  return api("/v1/settings", { method: "PUT", body: JSON.stringify(data), config: cfg });
}

export async function fetchSecretsAudit(cfg) {
  return api("/v1/settings/audit/secrets", { config: cfg });
}

// Billing
export async function fetchBillingUsage(cfg) {
  return api("/v1/billing/usage", { config: cfg });
}

export async function fetchBillingExport(cfg) {
  return api("/v1/billing/usage/export", { config: cfg });
}

export async function fetchAnalytics(days = 7, cfg) {
  return api(`/v1/analytics/timeseries?days=${days}`, { config: cfg });
}

export async function fetchAnalyticsSummary(cfg) {
  return api("/v1/analytics/summary", { config: cfg });
}

// Structured Outputs
export async function fetchStructuredOutputSchemas(cfg) {
  const res = await api("/v1/structured-outputs", { config: cfg });
  return res.items || [];
}

export async function createStructuredOutputSchema(data, cfg) {
  return api("/v1/structured-outputs", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateStructuredOutputSchema(id, data, cfg) {
  return api(`/v1/structured-outputs/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteStructuredOutputSchema(id, cfg) {
  return api(`/v1/structured-outputs/${id}`, { method: "DELETE", config: cfg });
}

export async function runStructuredOutput(id, data, cfg) {
  return api(`/v1/structured-outputs/${id}/run`, { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function previewStructuredOutput(id, data, cfg) {
  return api(`/v1/structured-outputs/${id}/preview`, { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function fetchStructuredOutputResults(id, cfg) {
  const res = await api(`/v1/structured-outputs/${id}/results`, { config: cfg });
  return res.items || [];
}

// CRM Integrations
export async function fetchCrmIntegrations(cfg) {
  const res = await api("/v1/crm", { config: cfg });
  return res.items || [];
}

export async function createCrmIntegration(data, cfg) {
  return api("/v1/crm", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateCrmIntegration(id, data, cfg) {
  return api(`/v1/crm/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteCrmIntegration(id, cfg) {
  return api(`/v1/crm/${id}`, { method: "DELETE", config: cfg });
}

export async function testCrmConnection(id, cfg) {
  return api(`/v1/crm/${id}/test`, { method: "POST", config: cfg });
}

export async function syncCrmContacts(id, cfg) {
  return api(`/v1/crm/${id}/sync`, { method: "POST", body: JSON.stringify({ type: "contacts" }), config: cfg });
}

export async function fetchCrmSyncLogs(id, cfg) {
  const res = await api(`/v1/crm/${id}/sync-logs`, { config: cfg });
  return res.items || [];
}

// Campaigns
export async function fetchCampaigns(cfg) {
  const res = await api("/v1/campaigns", { config: cfg });
  return res.items || [];
}

export async function createCampaign(data, cfg) {
  return api("/v1/campaigns", { method: "POST", body: JSON.stringify(data), config: cfg });
}

export async function updateCampaign(id, data, cfg) {
  return api(`/v1/campaigns/${id}`, { method: "PATCH", body: JSON.stringify(data), config: cfg });
}

export async function deleteCampaign(id, cfg) {
  return api(`/v1/campaigns/${id}`, { method: "DELETE", config: cfg });
}

export async function startCampaign(id, cfg) {
  return api(`/v1/campaigns/${id}/start`, { method: "POST", config: cfg });
}

export async function pauseCampaign(id, cfg) {
  return api(`/v1/campaigns/${id}/pause`, { method: "POST", config: cfg });
}

export async function uploadCampaignContacts(id, contacts, cfg) {
  return api(`/v1/campaigns/${id}/contacts`, { method: "POST", body: JSON.stringify({ contacts }), config: cfg });
}

export async function fetchCampaignContacts(id, cfg, status) {
  const query = status ? `?status=${status}` : "";
  const res = await api(`/v1/campaigns/${id}/contacts${query}`, { config: cfg });
  return res.items || [];
}

export async function fetchCampaignStats(id, cfg) {
  return api(`/v1/campaigns/${id}/stats`, { config: cfg });
}

// Chat API
export async function chatSend(messages, cfg, options = {}) {
  return api("/v1/chat", { method: "POST", body: JSON.stringify({ messages, ...options }), config: cfg });
}
