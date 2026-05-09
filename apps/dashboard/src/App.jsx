import React, { useEffect, useMemo, useState } from "react";
import {
  fetchHealth, fetchAgents, fetchCalls, fetchMonitoringMetrics,
  fetchBillingUsage, fetchSettings, updateSettings, fetchSecretsAudit,
  createAgent, deleteAgent,
  fetchTools, createTool, deleteTool,
  fetchKnowledgeBases, createKnowledgeBase, deleteKnowledgeBase,
  fetchPhoneNumbers, createPhoneNumber, deletePhoneNumber, assignPhoneNumberAgent,
  fetchSimulations, createSimulation, fetchSimulationRuns,
  fetchMonitors, createMonitor, fetchNotifiers, createNotifier, fetchIssues, fetchMonitorMetrics,
  getRuntimeConfig, setRuntimeConfig, fetchAnalytics,
  fetchCrmIntegrations, createCrmIntegration, updateCrmIntegration,
  deleteCrmIntegration, testCrmConnection, syncCrmContacts, fetchCrmSyncLogs,
  fetchStructuredOutputSchemas, createStructuredOutputSchema, updateStructuredOutputSchema,
  deleteStructuredOutputSchema, runStructuredOutput, previewStructuredOutput, fetchStructuredOutputResults,
  fetchCampaigns, createCampaign, updateCampaign, deleteCampaign,
  startCampaign, pauseCampaign, uploadCampaignContacts, fetchCampaignContacts, fetchCampaignStats
} from "./api.js";
import { sanitizeBdMobileInput, normalizeBangladeshMobile } from "./bdPhone.js";
import { Toast } from "./Toast.jsx";
import { CallDetailDrawer } from "./CallDetailDrawer.jsx";
import { useAuthStore } from "./authStore.js";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from "recharts";
import "./styles.css";

export function App() {
  const [page, setPage] = useState("overview");
  const [cfg, setCfg] = useState(getRuntimeConfig());
  const [toasts, setToasts] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState([]);
  const [calls, setCalls] = useState([]);
  const [tools, setTools] = useState([]);
  const [knowledgeBases, setKnowledgeBases] = useState([]);
  const [phoneNumbers, setPhoneNumbers] = useState([]);
  const [simulations, setSimulations] = useState([]);
  const [simRuns, setSimRuns] = useState([]);
  const [monitors, setMonitors] = useState([]);
  const [notifiers, setNotifiers] = useState([]);
  const [issues, setIssues] = useState([]);
  const [monitorMetrics, setMonitorMetrics] = useState(null);
  const [monitoring, setMonitoring] = useState(null);
  const [crmIntegrations, setCrmIntegrations] = useState([]);
  const [crmSyncLogs, setCrmSyncLogs] = useState([]);
  const [soSchemas, setSoSchemas] = useState([]);
  const [soResults, setSoResults] = useState({});
  const [campaigns, setCampaigns] = useState([]);
  const [campaignContacts, setCampaignContacts] = useState({});
  const [campaignStats, setCampaignStats] = useState({});
  const [billing, setBilling] = useState({ summary: { totalCost: 0, totalMinutes: 0, breakdown: {} } });
  const [settings, setSettings] = useState({});
  const [secretsAudit, setSecretsAudit] = useState(null);
  const [drawerCallId, setDrawerCallId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "dark");
  const [analytics, setAnalytics] = useState({ timeseries: [], statusDistribution: [] });
  const [analyticsDays, setAnalyticsDays] = useState(7);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }

  const PAGES = [
    { id: "overview", label: "Overview", icon: "◉" },
    { id: "assistants", label: "Assistants", icon: "⬡" },
    { id: "phone-numbers", label: "Phone Numbers", icon: "☎" },
    { id: "calls", label: "Call Logs", icon: "☏" },
    { id: "tools", label: "Tools", icon: "⚙" },
    { id: "knowledge", label: "Knowledge", icon: "◈" },
    { id: "simulations", label: "Simulations", icon: "⬢" },
    { id: "monitors", label: "Monitors", icon: "◉" },
    { id: "campaigns", label: "Campaigns", icon: "⌂" },
    { id: "structured-outputs", label: "Extract", icon: "◇" },
    { id: "crm", label: "CRM", icon: "⇄" },
    { id: "settings", label: "Settings", icon: "⚑" }
  ];

  async function loadData() {
    setLoading(true);
    try {
      const [healthData, agentsData, callsData, toolsData, kbData, phoneData, simData, simRunsData, monitorData, monitorMetricsData, notifierData, issueData, monitoringData, billingData, settingsData, secretsData, analyticsData, crmData, soData, campaignsData] = await Promise.allSettled([
        fetchHealth(cfg),
        fetchAgents(cfg),
        fetchCalls(cfg),
        fetchTools(cfg),
        fetchKnowledgeBases(cfg),
        fetchPhoneNumbers(cfg),
        fetchSimulations(cfg),
        fetchSimulationRuns(cfg),
        fetchMonitors(cfg),
        fetchMonitorMetrics(cfg),
        fetchNotifiers(cfg),
        fetchIssues(cfg),
        fetchMonitoringMetrics(cfg),
        fetchBillingUsage(cfg),
        fetchSettings(cfg),
        fetchSecretsAudit(cfg),
        fetchAnalytics(analyticsDays, cfg),
        fetchCrmIntegrations(cfg),
        fetchStructuredOutputSchemas(cfg),
        fetchCampaigns(cfg),
      ]);

      if (healthData.status === "fulfilled") setHealth(healthData.value);
      if (agentsData.status === "fulfilled") setAgents(agentsData.value || []);
      if (callsData.status === "fulfilled") setCalls(callsData.value || []);
      if (toolsData.status === "fulfilled") setTools(toolsData.value || []);
      if (kbData.status === "fulfilled") setKnowledgeBases(kbData.value || []);
      if (phoneData.status === "fulfilled") setPhoneNumbers(phoneData.value || []);
      if (simData.status === "fulfilled") setSimulations(simData.value || []);
      if (simRunsData.status === "fulfilled") setSimRuns(simRunsData.value || []);
      if (monitorData.status === "fulfilled") setMonitors(monitorData.value || []);
      if (monitorMetricsData.status === "fulfilled") setMonitorMetrics(monitorMetricsData.value);
      if (notifierData.status === "fulfilled") setNotifiers(notifierData.value || []);
      if (issueData.status === "fulfilled") setIssues(issueData.value || []);
      if (monitoringData.status === "fulfilled") setMonitoring(monitoringData.value);
      if (billingData.status === "fulfilled") setBilling(billingData.value || { summary: { totalCost: 0, totalMinutes: 0, breakdown: {} } });
      if (settingsData.status === "fulfilled") setSettings(settingsData.value || {});
      if (secretsData.status === "fulfilled") setSecretsAudit(secretsData.value);
      if (analyticsData.status === "fulfilled") setAnalytics(analyticsData.value || { timeseries: [], statusDistribution: [] });
      if (crmData.status === "fulfilled") setCrmIntegrations(crmData.value || []);
      if (soData.status === "fulfilled") setSoSchemas(soData.value || []);
      if (campaignsData.status === "fulfilled") setCampaigns(campaignsData.value || []);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [cfg.apiBase, cfg.apiKey]);
  useEffect(() => {
    const t = setInterval(loadData, 30000);
    return () => clearInterval(t);
  }, []);

  function toast(msg, type = "info") {
    const id = Date.now();
    setToasts(p => [...p, { id, msg, type }]);
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 4000);
  }

  const stats = useMemo(() => ({
    agents: agents.length,
    calls: calls.length,
    completed: calls.filter(c => c.status === "completed").length,
    running: calls.filter(c => ["in_progress", "ringing"].includes(c.status)).length,
    tools: tools.length,
    knowledgeBases: knowledgeBases.length,
    phoneNumbers: phoneNumbers.length,
    simulations: simulations.length,
    openIssues: issues?.filter(i => i.status === "new").length || 0
  }), [agents, calls, tools, knowledgeBases, phoneNumbers, simulations, issues]);

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>
        <div className="sidebarHeader">
          <span className="logo">BVAI</span>
          <button className="toggleBtn" onClick={() => setSidebarOpen(!sidebarOpen)}>{sidebarOpen ? "◀" : "▶"}</button>
        </div>
        <nav className="sidebarNav">
          {PAGES.map(p => (
            <button key={p.id} className={`navItem ${page === p.id ? "active" : ""}`} onClick={() => setPage(p.id)}>
              <span className="navIcon">{p.icon}</span>
              {sidebarOpen && <span className="navLabel">{p.label}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebarFooter">
          <div className="sidebarFooterContent">
            {health && <span className="statusDot green" />}
            {sidebarOpen && <span className="statusText">{health?.service || "BVAI"}</span>}
          </div>
          {sidebarOpen && (
            <div className="userSection">
              <div className="userInfo">
                <span className="userAvatar">{user?.name?.charAt(0) || "U"}</span>
                <span className="userEmail">{user?.email || "User"}</span>
              </div>
              <div className="userActions">
                <button className="themeToggle" onClick={toggleTheme} title="Toggle theme">
                  {theme === "dark" ? "☀" : "☾"}
                </button>
                <button className="logoutBtn" onClick={() => { logout(); }}>
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <h1>{PAGES.find(p => p.id === page)?.label || "Overview"}</h1>
          <div className="topbarActions">
            <span className="lastUpdate">Updated: {new Date().toLocaleTimeString()}</span>
            <button className="btn btnPrimary" onClick={loadData} disabled={loading}>{loading ? "Loading..." : "Refresh"}</button>
          </div>
        </header>

        <div className="content">
          {toasts.map(t => <Toast key={t.id} message={t.msg} type={t.type} onClose={() => setToasts(p => p.filter(x => x.id !== t.id))} />)}

          {page === "overview" && <OverviewPage stats={stats} health={health} monitoring={monitoring} billing={billing} monitorMetrics={monitorMetrics} calls={calls} agents={agents} analytics={analytics} analyticsDays={analyticsDays} setAnalyticsDays={setAnalyticsDays} />}
          {page === "assistants" && <AssistantsPage agents={agents} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "phone-numbers" && <PhoneNumbersPage phoneNumbers={phoneNumbers} agents={agents} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "calls" && <CallsPage calls={calls} cfg={cfg} setDrawerCallId={setDrawerCallId} />}
          {page === "tools" && <ToolsPage tools={tools} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "knowledge" && <KnowledgePage knowledgeBases={knowledgeBases} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "simulations" && <SimulationsPage simulations={simulations} simRuns={simRuns} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "monitors" && <MonitorsPage monitors={monitors} notifiers={notifiers} issues={issues} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "campaigns" && <CampaignsPage campaigns={campaigns} cfg={cfg} toast={toast} refresh={loadData} />}
          {page === "structured-outputs" && <StructuredOutputsPage schemas={soSchemas} results={soResults} cfg={cfg} toast={toast} refresh={loadData} setResults={setSoResults} />}
          {page === "crm" && <CrmPage integrations={crmIntegrations} syncLogs={crmSyncLogs} cfg={cfg} toast={toast} refresh={loadData} setSyncLogs={setCrmSyncLogs} />}
          {page === "settings" && <SettingsPage settings={settings} secretsAudit={secretsAudit} cfg={cfg} setCfg={setCfg} toast={toast} refresh={loadData} />}
        </div>
      </main>

      {drawerCallId && <CallDetailDrawer callId={drawerCallId} config={cfg} onClose={() => setDrawerCallId(null)} />}
    </div>
  );
}

function OverviewPage({ stats, health, monitoring, billing, monitorMetrics, calls, agents, analytics, analyticsDays, setAnalyticsDays }) {
  const COLORS = ["#4f46e5", "#10b981", "#ef4444", "#f59e0b", "#6366f1", "#8b5cf6"];

  return (
    <div className="overviewGrid">
      <div className="statCards">
        <Stat label="Assistants" value={stats.agents} />
        <Stat label="Total Calls" value={stats.calls} />
        <Stat label="Completed" value={stats.completed} />
        <Stat label="Running" value={stats.running} />
        <Stat label="Tools" value={stats.tools} />
        <Stat label="Knowledge Bases" value={stats.knowledgeBases} />
        <Stat label="Phone Numbers" value={stats.phoneNumbers} />
        <Stat label="Simulations" value={stats.simulations} />
        <Stat label="Open Issues" value={stats.openIssues} />
      </div>

      <div className="overviewCharts">
        <div className="card chartCard">
          <div className="chartHeader">
            <h3>Call Volume</h3>
            <div className="chartControls">
              {[7, 14, 30].map(d => (
                <button key={d} className={`chartBtn ${analyticsDays === d ? "active" : ""}`} onClick={() => setAnalyticsDays(d)}>{d}d</button>
              ))}
            </div>
          </div>
          {analytics.timeseries && analytics.timeseries.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={analytics.timeseries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" fill="#4f46e5" name="Total" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" fill="#10b981" name="Completed" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failed" fill="#ef4444" name="Failed" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="chartEmpty">No data available</div>
          )}
        </div>

        <div className="card chartCard">
          <h3>Call Duration Trend</h3>
          {analytics.timeseries && analytics.timeseries.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={analytics.timeseries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="avg_duration" stroke="#f59e0b" strokeWidth={2} name="Avg Duration (s)" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="chartEmpty">No data available</div>
          )}
        </div>

        <div className="card chartCard">
          <h3>Cost Trend</h3>
          {analytics.timeseries && analytics.timeseries.some(d => d.cost > 0) ? (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={analytics.timeseries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `$${v.toFixed(2)}`} />
                <Tooltip formatter={v => `$${v.toFixed(4)}`} />
                <Line type="monotone" dataKey="cost" stroke="#8b5cf6" strokeWidth={2} name="Cost ($)" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="chartEmpty">No cost data available</div>
          )}
        </div>

        <div className="card chartCard">
          <h3>Call Status Distribution</h3>
          {analytics.statusDistribution && analytics.statusDistribution.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={analytics.statusDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="count"
                  nameKey="status"
                >
                  {analytics.statusDistribution.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="chartEmpty">No data available</div>
          )}
        </div>
      </div>

      <div className="overviewCards">
        <div className="card">
          <h3>System Health</h3>
          <div className="healthRow">
            <span>Status</span>
            <strong>{health?.ok ? "Healthy" : "Unknown"}</strong>
          </div>
          <div className="healthRow">
            <span>Database</span>
            <strong>{health?.database?.mode || "N/A"}</strong>
          </div>
          {monitorMetrics && (
            <>
              <div className="healthRow">
                <span>Monitors</span>
                <strong>{monitorMetrics.totalMonitors}</strong>
              </div>
              <div className="healthRow">
                <span>Open Issues</span>
                <strong>{monitorMetrics.openIssues}</strong>
              </div>
            </>
          )}
          {billing?.summary && (
            <>
              <div className="healthRow">
                <span>Est. Cost</span>
                <strong>${billing.summary.totalCost?.toFixed(2) || "0.00"}</strong>
              </div>
              <div className="healthRow">
                <span>Minutes</span>
                <strong>{billing.summary.totalMinutes?.toFixed(1) || "0"}</strong>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <h3>Recent Calls</h3>
          <div className="recentCalls">
            {calls.slice(0, 5).map(c => (
              <div key={c.id} className="recentCallRow">
                <span className={`badge ${c.status}`}>{c.status}</span>
                <span>{c.direction}</span>
                <span className="mono">{c.toNumber || c.fromNumber}</span>
              </div>
            ))}
            {calls.length === 0 && <p className="empty">No calls yet</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return <div className="statCard"><span className="statValue">{value}</span><span className="statLabel">{label}</span></div>;
}

function AssistantsPage({ agents, cfg, toast, refresh }) {
  const [form, setForm] = useState({ name: "", language: "bn-BD", model: "gpt-4o-mini", sttProvider: "deepgram", llmProvider: "openai", ttsProvider: "elevenlabs", voiceId: "", systemPrompt: "" });
  const [creating, setCreating] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setCreating(true);
    try {
      await createAgent(form, cfg);
      setForm({ name: "", language: "bn-BD", model: "gpt-4o-mini", sttProvider: "deepgram", llmProvider: "openai", ttsProvider: "elevenlabs", voiceId: "", systemPrompt: "" });
      toast("Agent created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
    finally { setCreating(false); }
  }

  async function handleDelete(id) {
    try {
      await deleteAgent(id, cfg);
      toast("Agent deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="card">
        <h3>Create Assistant</h3>
        <form onSubmit={handleCreate} className="form">
          <div className="formRow">
            <label>Name <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="Bangla Support Agent" /></label>
            <label>Language <input value={form.language} onChange={e => setForm(p => ({...p, language: e.target.value}))} placeholder="bn-BD" /></label>
            <label>LLM Model <input value={form.model} onChange={e => setForm(p => ({...p, model: e.target.value}))} placeholder="gpt-4o-mini" /></label>
          </div>
          <div className="formRow">
            <label>STT Provider <select value={form.sttProvider} onChange={e => setForm(p => ({...p, sttProvider: e.target.value}))}><option value="deepgram">Deepgram</option><option value="gladia">Gladia</option></select></label>
            <label>LLM Provider <select value={form.llmProvider} onChange={e => setForm(p => ({...p, llmProvider: e.target.value}))}><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google</option></select></label>
            <label>TTS Provider <select value={form.ttsProvider} onChange={e => setForm(p => ({...p, ttsProvider: e.target.value}))}><option value="elevenlabs">ElevenLabs</option><option value="playht">PlayHT</option><option value="cartesia">Cartesia</option></select></label>
          </div>
          <div className="formRow">
            <label>Voice ID <input value={form.voiceId} onChange={e => setForm(p => ({...p, voiceId: e.target.value}))} placeholder="elevenlabs voice id" /></label>
          </div>
          <label>System Prompt <textarea value={form.systemPrompt} onChange={e => setForm(p => ({...p, systemPrompt: e.target.value}))} placeholder="You are a helpful Bangla voice assistant..." rows={3} /></label>
          <button type="submit" className="btn btnPrimary" disabled={creating}>{creating ? "Creating..." : "Create Assistant"}</button>
        </form>
      </div>

      <div className="card">
        <h3>Assistants ({agents.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Language</th><th>LLM</th><th>STT</th><th>TTS</th><th>Voice</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {agents.map(a => (
              <tr key={a.id}>
                <td><strong>{a.name}</strong></td>
                <td>{a.language}</td>
                <td>{a.llmModel || a.model}</td>
                <td>{a.sttProvider}</td>
                <td>{a.ttsProvider}</td>
                <td>{a.voiceId || "-"}</td>
                <td>{new Date(a.createdAt).toLocaleDateString()}</td>
                <td><button className="btn btnDanger" onClick={() => handleDelete(a.id)}>Delete</button></td>
              </tr>
            ))}
            {agents.length === 0 && <tr><td colSpan="8" className="empty">No assistants yet</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PhoneNumbersPage({ phoneNumbers, agents, cfg, toast, refresh }) {
  const [form, setForm] = useState({ phoneNumber: "", provider: "twilio" });
  const [buying, setBuying] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.phoneNumber) return;
    setBuying(true);
    try {
      if (form.provider === "twilio") {
        await fetch("/v1/phone-numbers/buy", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": cfg.apiKey }, body: JSON.stringify(form) }).then(r => { if (!r.ok) throw new Error("Buy failed"); return r.json(); });
      } else {
        const { createPhoneNumber } = await import("./api.js");
        await createPhoneNumber(form, cfg);
      }
      setForm({ phoneNumber: "", provider: "twilio" });
      toast("Phone number added", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
    finally { setBuying(false); }
  }

  async function handleAssign(phoneId, agentId) {
    try {
      const { assignPhoneNumberAgent } = await import("./api.js");
      await assignPhoneNumberAgent(phoneId, agentId, cfg);
      toast("Agent assigned", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleDelete(id) {
    try {
      const { deletePhoneNumber } = await import("./api.js");
      await deletePhoneNumber(id, cfg);
      toast("Number deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="card">
        <h3>Add Phone Number</h3>
        <form onSubmit={handleCreate} className="form">
          <div className="formRow">
            <label>Provider <select value={form.provider} onChange={e => setForm(p => ({...p, provider: e.target.value}))}><option value="twilio">Twilio</option><option value="telnyx">Telnyx</option></select></label>
            <label>Phone Number <input value={form.phoneNumber} onChange={e => setForm(p => ({...p, phoneNumber: e.target.value}))} placeholder="+8801XXXXXXXXX" /></label>
          </div>
          <button type="submit" className="btn btnPrimary" disabled={buying}>{buying ? "Buying..." : "Add Number"}</button>
        </form>
      </div>

      <div className="card">
        <h3>Phone Numbers ({phoneNumbers.length})</h3>
        <table>
          <thead><tr><th>Number</th><th>Provider</th><th>Agent</th><th>Status</th><th>Capabilities</th><th></th></tr></thead>
          <tbody>
            {phoneNumbers.map(n => (
              <tr key={n.id}>
                <td><strong>{n.phoneNumber}</strong></td>
                <td>{n.provider}</td>
                <td>
                  <select defaultValue={n.agentId || ""} onChange={e => handleAssign(n.id, e.target.value)}>
                    <option value="">None</option>
                    {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </td>
                <td><span className={`badge ${n.status}`}>{n.status}</span></td>
                <td>{n.capabilities?.voice ? "Voice" : ""}{n.capabilities?.sms ? ", SMS" : ""}</td>
                <td><button className="btn btnDanger" onClick={() => handleDelete(n.id)}>Delete</button></td>
              </tr>
            ))}
            {phoneNumbers.length === 0 && <tr><td colSpan="6" className="empty">No phone numbers</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CallsPage({ calls, cfg, setDrawerCallId }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = calls.filter(c => {
    const matchStatus = filter === "all" || c.status === filter;
    const q = search.toLowerCase();
    const matchSearch = !q || (c.fromNumber||"").includes(q) || (c.toNumber||"").includes(q) || c.id.includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <div className="pageContent">
      <div className="card">
        <div className="tableHeader">
          <h3>Call Logs ({filtered.length})</h3>
          <div className="filters">
            <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
            <select value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="in_progress">In Progress</option>
              <option value="failed">Failed</option>
              <option value="ringing">Ringing</option>
              <option value="queued">Queued</option>
            </select>
          </div>
        </div>
        <table>
          <thead><tr><th>ID</th><th>Direction</th><th>From</th><th>To</th><th>Status</th><th>Duration</th><th>Created</th></tr></thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id} onClick={() => setDrawerCallId(c.id)} className="clickable">
                <td className="mono">{c.id.slice(0,8)}...</td>
                <td>{c.direction}</td>
                <td>{c.fromNumber}</td>
                <td>{c.toNumber}</td>
                <td><span className={`badge ${c.status}`}>{c.status}</span></td>
                <td>{c.durationSeconds ? `${c.durationSeconds}s` : "-"}</td>
                <td>{new Date(c.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan="7" className="empty">No calls</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ToolsPage({ tools, cfg, toast, refresh }) {
  const [form, setForm] = useState({ name: "", type: "apiRequest", description: "", config: {} });
  const [creating, setCreating] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name || !form.type) return;
    setCreating(true);
    try {
      const { createTool } = await import("./api.js");
      await createTool(form, cfg);
      setForm({ name: "", type: "apiRequest", description: "", config: {} });
      toast("Tool created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
    finally { setCreating(false); }
  }

  async function handleDelete(id) {
    try {
      const { deleteTool } = await import("./api.js");
      await deleteTool(id, cfg);
      toast("Tool deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="card">
        <h3>Create Tool</h3>
        <form onSubmit={handleCreate} className="form">
          <div className="formRow">
            <label>Name <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="fetch-order-status" /></label>
            <label>Type <select value={form.type} onChange={e => setForm(p => ({...p, type: e.target.value}))}><option value="apiRequest">API Request</option><option value="transferCall">Transfer Call</option><option value="endCall">End Call</option><option value="sendSMS">Send SMS</option><option value="sendDTMF">Send DTMF</option><option value="knowledgeSearch">Knowledge Search</option></select></label>
          </div>
          <label>Description <input value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} placeholder="What this tool does" /></label>
          <button type="submit" className="btn btnPrimary" disabled={creating}>{creating ? "Creating..." : "Create Tool"}</button>
        </form>
      </div>

      <div className="card">
        <h3>Tools ({tools.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Type</th><th>Description</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {tools.map(t => (
              <tr key={t.id}>
                <td><strong>{t.name}</strong></td>
                <td><span className="badge tool">{t.type}</span></td>
                <td>{t.description || "-"}</td>
                <td>{new Date(t.createdAt).toLocaleDateString()}</td>
                <td><button className="btn btnDanger" onClick={() => handleDelete(t.id)}>Delete</button></td>
              </tr>
            ))}
            {tools.length === 0 && <tr><td colSpan="5" className="empty">No tools</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function KnowledgePage({ knowledgeBases, cfg, toast, refresh }) {
  const [form, setForm] = useState({ name: "", description: "", provider: "local" });

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name) return;
    try {
      const { createKnowledgeBase } = await import("./api.js");
      await createKnowledgeBase(form, cfg);
      setForm({ name: "", description: "", provider: "local" });
      toast("Knowledge base created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleDelete(id) {
    try {
      const { deleteKnowledgeBase } = await import("./api.js");
      await deleteKnowledgeBase(id, cfg);
      toast("Deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="card">
        <h3>Create Knowledge Base</h3>
        <form onSubmit={handleCreate} className="form">
          <div className="formRow">
            <label>Name <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="Product Manual" /></label>
            <label>Provider <select value={form.provider} onChange={e => setForm(p => ({...p, provider: e.target.value}))}><option value="local">Local</option><option value="pinecone">Pinecone</option></select></label>
          </div>
          <label>Description <input value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} placeholder="What this KB contains" /></label>
          <button type="submit" className="btn btnPrimary">Create Knowledge Base</button>
        </form>
      </div>

      <div className="card">
        <h3>Knowledge Bases ({knowledgeBases.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Provider</th><th>Description</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {knowledgeBases.map(kb => (
              <tr key={kb.id}>
                <td><strong>{kb.name}</strong></td>
                <td>{kb.provider}</td>
                <td>{kb.description || "-"}</td>
                <td>{new Date(kb.createdAt).toLocaleDateString()}</td>
                <td><button className="btn btnDanger" onClick={() => handleDelete(kb.id)}>Delete</button></td>
              </tr>
            ))}
            {knowledgeBases.length === 0 && <tr><td colSpan="5" className="empty">No knowledge bases</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SimulationsPage({ simulations, simRuns, cfg, toast, refresh }) {
  const [form, setForm] = useState({ name: "", targetAgentId: "", targetType: "assistant" });

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name) return;
    try {
      const { createSimulation } = await import("./api.js");
      await createSimulation(form, cfg);
      setForm({ name: "", targetAgentId: "", targetType: "assistant" });
      toast("Simulation created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="card">
        <h3>Create Simulation</h3>
        <form onSubmit={handleCreate} className="form">
          <div className="formRow">
            <label>Name <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="Test booking flow" /></label>
            <label>Target Type <select value={form.targetType} onChange={e => setForm(p => ({...p, targetType: e.target.value}))}><option value="assistant">Assistant</option><option value="squad">Squad</option></select></label>
          </div>
          <button type="submit" className="btn btnPrimary">Create Simulation</button>
        </form>
      </div>

      <div className="card">
        <h3>Simulations ({simulations.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Target Type</th><th>Status</th><th>Created</th></tr></thead>
          <tbody>
            {simulations.map(s => (
              <tr key={s.id}>
                <td><strong>{s.name}</strong></td>
                <td>{s.targetType}</td>
                <td><span className={`badge ${s.status}`}>{s.status}</span></td>
                <td>{new Date(s.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {simulations.length === 0 && <tr><td colSpan="4" className="empty">No simulations</td></tr>}
          </tbody>
        </table>
      </div>

      {simRuns.length > 0 && (
        <div className="card">
          <h3>Recent Runs ({simRuns.length})</h3>
          <table>
            <thead><tr><th>Run ID</th><th>Status</th><th>Passed</th><th>Started</th></tr></thead>
            <tbody>
              {simRuns.slice(0, 10).map(r => (
                <tr key={r.id}>
                  <td className="mono">{r.id}</td>
                  <td><span className={`badge ${r.status}`}>{r.status}</span></td>
                  <td>{r.passed !== undefined ? (r.passed ? "✓ Pass" : "✗ Fail") : "-"}</td>
                  <td>{r.startedAt ? new Date(r.startedAt).toLocaleString() : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MonitorsPage({ monitors, notifiers, issues, cfg, toast, refresh }) {
  const [monitorForm, setMonitorForm] = useState({ name: "", category: "technical" });
  const [notifierForm, setNotifierForm] = useState({ name: "", type: "email", config: {} });

  async function handleCreateMonitor(e) {
    e.preventDefault();
    if (!monitorForm.name) return;
    try {
      const { createMonitor } = await import("./api.js");
      await createMonitor(monitorForm, cfg);
      setMonitorForm({ name: "", category: "technical" });
      toast("Monitor created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleCreateNotifier(e) {
    e.preventDefault();
    if (!notifierForm.name) return;
    try {
      const { createNotifier } = await import("./api.js");
      await createNotifier(notifierForm, cfg);
      setNotifierForm({ name: "", type: "email", config: {} });
      toast("Notifier created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="grid twoCol">
        <div className="card">
          <h3>Create Monitor</h3>
          <form onSubmit={handleCreateMonitor} className="form">
            <label>Name <input value={monitorForm.name} onChange={e => setMonitorForm(p => ({...p, name: e.target.value}))} placeholder="Error Rate Monitor" /></label>
            <label>Category <select value={monitorForm.category} onChange={e => setMonitorForm(p => ({...p, category: e.target.value}))}><option value="technical">Technical</option><option value="business">Business</option><option value="quality">Quality</option></select></label>
            <button type="submit" className="btn btnPrimary">Create Monitor</button>
          </form>
        </div>

        <div className="card">
          <h3>Create Notifier</h3>
          <form onSubmit={handleCreateNotifier} className="form">
            <label>Name <input value={notifierForm.name} onChange={e => setNotifierForm(p => ({...p, name: e.target.value}))} placeholder="Slack Alerts" /></label>
            <label>Type <select value={notifierForm.type} onChange={e => setNotifierForm(p => ({...p, type: e.target.value}))}><option value="email">Email</option><option value="slack">Slack</option><option value="webhook">Webhook</option></select></label>
            <button type="submit" className="btn btnPrimary">Create Notifier</button>
          </form>
        </div>
      </div>

      <div className="card">
        <h3>Monitors ({monitors.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Category</th><th>Created</th></tr></thead>
          <tbody>
            {monitors.map(m => (
              <tr key={m.id}>
                <td><strong>{m.name}</strong></td>
                <td>{m.category}</td>
                <td>{new Date(m.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {monitors.length === 0 && <tr><td colSpan="3" className="empty">No monitors</td></tr>}
          </tbody>
        </table>
      </div>

      {issues.length > 0 && (
        <div className="card">
          <h3>Active Issues ({issues.length})</h3>
          <table>
            <thead><tr><th>Severity</th><th>Status</th><th>Created</th></tr></thead>
            <tbody>
              {issues.map(i => (
                <tr key={i.id}>
                  <td><span className={`badge ${i.severity}`}>{i.severity}</span></td>
                  <td><span className={`badge ${i.status}`}>{i.status}</span></td>
                  <td>{new Date(i.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StructuredOutputsPage({ schemas, results, cfg, toast, refresh, setResults }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", jsonSchema: { name: "", schema: { type: "object", properties: {} }, strict: true }, llmModel: "" });
  const [selectedSchema, setSelectedSchema] = useState(null);
  const [inputText, setInputText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [previewOutput, setPreviewOutput] = useState(null);

  const SCHEMA_TEMPLATES = {
    "Call Summary": {
      name: "call_summary",
      schema: {
        type: "object",
        properties: {
          summary: { type: "string", description: "Brief summary of the call" },
          outcome: { type: "string", enum: ["resolved", "unresolved", "follow-up-needed", "not-interested"], description: "Call outcome" },
          actionItems: { type: "array", items: { type: "string" }, description: "Action items from the call" },
          sentiment: { type: "string", enum: ["positive", "neutral", "negative"], description: "Overall customer sentiment" },
          urgency: { type: "string", enum: ["low", "medium", "high", "critical"], description: "Urgency level" }
        },
        required: ["summary", "outcome", "sentiment", "urgency"]
      }
    },
    "Customer Info": {
      name: "customer_info",
      schema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Customer name mentioned" },
          email: { type: "string", description: "Customer email mentioned" },
          phone: { type: "string", description: "Customer phone number mentioned" },
          accountId: { type: "string", description: "Account or order ID mentioned" },
          issue: { type: "string", description: "The issue or reason for calling" }
        },
        required: ["issue"]
      }
    },
    "Lead Qualification": {
      name: "lead_qualification",
      schema: {
        type: "object",
        properties: {
          qualified: { type: "boolean", description: "Is this a qualified lead" },
          budget: { type: "string", enum: ["none", "small", "medium", "large", "unknown"], description: "Budget range" },
          timeline: { type: "string", enum: ["immediate", "1-3 months", "3-6 months", "6+ months", "unknown"], description: "Purchase timeline" },
          authority: { type: "string", enum: ["decision-maker", "influencer", "user", "unknown"], description: "Decision-making authority" },
          needs: { type: "string", description: "Key needs or requirements expressed" },
          score: { type: "integer", description: "Lead score 1-10", minimum: 1, maximum: 10 }
        },
        required: ["qualified", "score"]
      }
    }
  };

  function applyTemplate(name) {
    const tpl = SCHEMA_TEMPLATES[name];
    if (tpl) {
      setForm(p => ({ ...p, jsonSchema: tpl, name: name }));
    }
  }

  function updateSchemaField(path, value) {
    setForm(p => {
      const updated = { ...p, jsonSchema: { ...p.jsonSchema } };
      const parts = path.split(".");
      let obj = updated.jsonSchema;
      for (let i = 0; i < parts.length - 1; i++) {
        obj = obj[parts[i]];
      }
      obj[parts[parts.length - 1]] = value;
      return updated;
    });
  }

  function addProperty() {
    setForm(p => {
      const props = { ...(p.jsonSchema.schema?.properties || {}) };
      const key = `field_${Object.keys(props).length + 1}`;
      props[key] = { type: "string", description: "" };
      return {
        ...p,
        jsonSchema: {
          ...p.jsonSchema,
          schema: { ...p.jsonSchema.schema, properties: props }
        }
      };
    });
  }

  function removeProperty(key) {
    setForm(p => {
      const props = { ...(p.jsonSchema.schema?.properties || {}) };
      delete props[key];
      return {
        ...p,
        jsonSchema: {
          ...p.jsonSchema,
          schema: { ...p.jsonSchema.schema, properties: props }
        }
      };
    });
  }

  function updateProperty(key, field, value) {
    setForm(p => {
      const props = { ...(p.jsonSchema.schema?.properties || {}) };
      props[key] = { ...props[key], [field]: value };
      return {
        ...p,
        jsonSchema: {
          ...p.jsonSchema,
          schema: { ...p.jsonSchema.schema, properties: props }
        }
      };
    });
  }

  function updateRequired(field, checked) {
    setForm(p => {
      const req = [...(p.jsonSchema.schema?.required || [])];
      if (checked && !req.includes(field)) req.push(field);
      if (!checked) return { ...p, jsonSchema: { ...p.jsonSchema, schema: { ...p.jsonSchema.schema, required: req.filter(f => f !== field) } } };
      return { ...p, jsonSchema: { ...p.jsonSchema, schema: { ...p.jsonSchema.schema, required: req } } };
    });
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name || !form.jsonSchema?.schema) return;
    try {
      await createStructuredOutputSchema(form, cfg);
      setForm({ name: "", description: "", jsonSchema: { name: "", schema: { type: "object", properties: {} }, strict: true }, llmModel: "" });
      setShowForm(false);
      toast("Schema created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleDelete(id) {
    try {
      await deleteStructuredOutputSchema(id, cfg);
      toast("Schema deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleRun(schema) {
    if (!inputText.trim()) return toast("Enter text to analyze", "error");
    setExtracting(true);
    setPreviewOutput(null);
    try {
      const result = await runStructuredOutput(schema.id, { inputText }, cfg);
      setPreviewOutput(result);
      toast("Extraction complete", "success");
      const resultsList = await fetchStructuredOutputResults(schema.id, cfg);
      setResults(p => ({ ...p, [schema.id]: resultsList }));
    } catch (err) { toast(err.message, "error"); }
    finally { setExtracting(false); }
  }

  async function handlePreview(schema) {
    if (!inputText.trim()) return toast("Enter text to analyze", "error");
    setExtracting(true);
    setPreviewOutput(null);
    try {
      const result = await previewStructuredOutput(schema.id, { inputText }, cfg);
      setPreviewOutput(result);
    } catch (err) { toast(err.message, "error"); }
    finally { setExtracting(false); }
  }

  async function loadResults(schemaId) {
    try {
      const r = await fetchStructuredOutputResults(schemaId, cfg);
      setResults(p => ({ ...p, [schemaId]: r }));
    } catch { }
  }

  useEffect(() => {
    schemas.forEach(s => loadResults(s.id));
  }, [schemas.length]);

  const fields = selectedSchema ? (selectedSchema.jsonSchema?.schema?.properties || {}) : {};

  return (
    <div className="pageContent">
      <div className="grid twoCol">
        <div className="card">
          <div className="tableHeader">
            <h3>Schemas ({schemas.length})</h3>
            <button className="btn btnPrimary" onClick={() => setShowForm(!showForm)}>
              {showForm ? "Cancel" : "New Schema"}
            </button>
          </div>

          {showForm && (
            <form onSubmit={handleCreate} className="form" style={{ marginBottom: "1rem" }}>
              <label>Template
                <select onChange={e => e.target.value && applyTemplate(e.target.value)}>
                  <option value="">Choose template...</option>
                  {Object.keys(SCHEMA_TEMPLATES).map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label>Name <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="call_summary" /></label>
              <label>Description <input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Extract call summary data" /></label>
              <label>LLM Model (optional) <input value={form.llmModel} onChange={e => setForm(p => ({ ...p, llmModel: e.target.value }))} placeholder="gpt-4o-mini" /></label>

              <div style={{ border: "1px solid var(--border)", borderRadius: "6px", padding: "0.75rem", marginTop: "0.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                  <strong>Properties</strong>
                  <button type="button" className="btn btnSecondary" onClick={addProperty}>+ Add</button>
                </div>
                {Object.entries(form.jsonSchema?.schema?.properties || {}).map(([key, prop]) => (
                  <div key={key} style={{ display: "flex", gap: "0.25rem", alignItems: "center", marginBottom: "0.25rem" }}>
                    <input size={8} value={key} onChange={e => {
                      const newKey = e.target.value.replace(/\s/g, "_");
                      const props = { ...form.jsonSchema.schema.properties };
                      props[newKey] = props[key];
                      delete props[key];
                      setForm(p => ({ ...p, jsonSchema: { ...p.jsonSchema, schema: { ...p.jsonSchema.schema, properties: props, required: p.jsonSchema.schema.required?.map(f => f === key ? newKey : f) } } }));
                    }} style={{ width: "90px" }} />
                    <select value={prop.type || "string"} onChange={e => updateProperty(key, "type", e.target.value)} style={{ width: "80px" }}>
                      <option value="string">string</option>
                      <option value="number">number</option>
                      <option value="boolean">boolean</option>
                      <option value="integer">integer</option>
                    </select>
                    <input size={12} value={prop.description || ""} onChange={e => updateProperty(key, "description", e.target.value)} placeholder="description" style={{ flex: 1 }} />
                    <label style={{ whiteSpace: "nowrap", fontSize: "0.75rem" }}>
                      <input type="checkbox" checked={(form.jsonSchema.schema?.required || []).includes(key)} onChange={e => updateRequired(key, e.target.checked)} /> req
                    </label>
                    <button type="button" className="btn btnDanger" style={{ padding: "2px 6px", fontSize: "0.75rem" }} onClick={() => removeProperty(key)}>×</button>
                  </div>
                ))}
                {Object.keys(form.jsonSchema?.schema?.properties || {}).length === 0 && <p className="empty" style={{ fontSize: "0.85rem" }}>No properties yet. Click "+ Add" or use a template.</p>}
              </div>

              <button type="submit" className="btn btnPrimary" style={{ marginTop: "0.5rem" }}>Save Schema</button>
            </form>
          )}

          {schemas.length === 0 && !showForm && <p className="empty">No schemas. Create one to extract structured data from call transcripts.</p>}

          {schemas.map(s => (
            <div key={s.id} className="integrationCard" style={{ border: "1px solid var(--border)", borderRadius: "8px", padding: "0.75rem", marginBottom: "0.5rem", cursor: "pointer" }}
              onClick={() => setSelectedSchema(selectedSchema?.id === s.id ? null : s)}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div><strong>{s.name}</strong> <span className="badge tool">{s.llmModel || "gpt-4o-mini"}</span></div>
                <button className="btn btnDanger" style={{ padding: "2px 8px", fontSize: "0.75rem" }} onClick={e => { e.stopPropagation(); handleDelete(s.id); }}>Delete</button>
              </div>
              {s.description && <div style={{ fontSize: "0.85rem", color: "var(--textSecondary)" }}>{s.description}</div>}
              <div style={{ fontSize: "0.75rem", color: "var(--textSecondary)", marginTop: "0.25rem" }}>
                Props: {Object.keys(s.jsonSchema?.schema?.properties || {}).length} | {s.isDefault ? "Default" : ""}
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Extract Data</h3>
          {!selectedSchema ? (
            <p className="empty">Select a schema from the left to start extracting data.</p>
          ) : (
            <>
              <div style={{ marginBottom: "0.5rem" }}>
                <strong>Schema: {selectedSchema.name}</strong>
                <pre style={{ fontSize: "0.7rem", background: "var(--bg)", padding: "0.5rem", borderRadius: "4px", maxHeight: "150px", overflow: "auto", marginTop: "0.25rem" }}>
                  {JSON.stringify(selectedSchema.jsonSchema?.schema || {}, null, 2)}
                </pre>
              </div>
              <label>Input Text
                <textarea value={inputText} onChange={e => setInputText(e.target.value)} rows={5} placeholder="Paste call transcript or conversation text here..." />
              </label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button className="btn btnPrimary" onClick={() => handleRun(selectedSchema)} disabled={extracting}>
                  {extracting ? "Extracting..." : "Run Extraction"}
                </button>
                <button className="btn btnSecondary" onClick={() => handlePreview(selectedSchema)} disabled={extracting}>
                  Preview Only
                </button>
              </div>

              {previewOutput && (
                <div style={{ marginTop: "1rem" }}>
                  <h4>Result</h4>
                  {previewOutput.processingTimeMs && <div style={{ fontSize: "0.8rem", color: "var(--textSecondary)" }}>Processed in {previewOutput.processingTimeMs}ms</div>}
                  <pre style={{ background: "var(--bg)", padding: "0.75rem", borderRadius: "6px", overflow: "auto", maxHeight: "300px", fontSize: "0.85rem" }}>
                    {JSON.stringify(previewOutput.output, null, 2)}
                  </pre>
                </div>
              )}

              {results[selectedSchema.id] && results[selectedSchema.id].length > 0 && (
                <div style={{ marginTop: "1rem" }}>
                  <h4>Previous Results ({results[selectedSchema.id].length})</h4>
                  <div style={{ maxHeight: "200px", overflow: "auto" }}>
                    {results[selectedSchema.id].slice(0, 10).map(r => (
                      <div key={r.id} style={{ border: "1px solid var(--border)", borderRadius: "4px", padding: "0.5rem", marginBottom: "0.25rem", fontSize: "0.8rem" }}>
                        <div style={{ color: "var(--textSecondary)" }}>{new Date(r.createdAt).toLocaleString()} · {r.processingTimeMs}ms</div>
                        <pre style={{ margin: 0, fontSize: "0.75rem" }}>{JSON.stringify(r.output, null, 2)}</pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CampaignsPage({ campaigns, cfg, toast, refresh }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", agentId: "", dailyLimit: 100, callWindowStart: "09:00", callWindowEnd: "21:00", timezone: "Asia/Dhaka" });
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [contactInput, setContactInput] = useState("");
  const [campaignDetail, setCampaignDetail] = useState(null);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name) return;
    try {
      await createCampaign(form, cfg);
      setForm({ name: "", description: "", agentId: "", dailyLimit: 100, callWindowStart: "09:00", callWindowEnd: "21:00", timezone: "Asia/Dhaka" });
      setShowForm(false);
      toast("Campaign created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleStart(id) {
    try { await startCampaign(id, cfg); toast("Campaign started", "success"); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }

  async function handlePause(id) {
    try { await pauseCampaign(id, cfg); toast("Campaign paused", "success"); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }

  async function handleDelete(id) {
    try { await deleteCampaign(id, cfg); toast("Campaign deleted", "success"); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }

  async function selectCampaign(c) {
    setSelectedCampaign(c);
    setContacts([]);
    setContactInput("");
    try {
      const stats = await fetchCampaignStats(c.id, cfg);
      setCampaignDetail(stats);
      const cList = await fetchCampaignContacts(c.id, cfg);
      setContacts(cList);
    } catch { setCampaignDetail(null); }
  }

  async function handleUpload() {
    if (!contactInput.trim() || !selectedCampaign) return;
    const lines = contactInput.trim().split("\n").filter(l => l.trim());
    const parsed = lines.map(l => {
      const parts = l.split(",");
      return { phone: parts[0].trim(), name: parts[1]?.trim() || null };
    });
    try {
      const result = await uploadCampaignContacts(selectedCampaign.id, parsed, cfg);
      toast(`${result.added} contacts added${result.skipped ? `, ${result.skipped} skipped (DNC)` : ""}`, "success");
      setContactInput("");
      selectCampaign(selectedCampaign);
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  return (
    <div className="pageContent">
      <div className="grid twoCol">
        <div className="card">
          <div className="tableHeader">
            <h3>Campaigns ({campaigns.length})</h3>
            <button className="btn btnPrimary" onClick={() => setShowForm(!showForm)}>
              {showForm ? "Cancel" : "New Campaign"}
            </button>
          </div>

          {showForm && (
            <form onSubmit={handleCreate} className="form" style={{ marginBottom: "1rem" }}>
              <div className="formRow">
                <label>Name <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="Q3 Sales Campaign" /></label>
                <label>Daily Limit <input type="number" value={form.dailyLimit} onChange={e => setForm(p => ({...p, dailyLimit: parseInt(e.target.value)}))} /></label>
              </div>
              <label>Description <input value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} placeholder="Campaign description" /></label>
              <div className="formRow">
                <label>Window Start <input value={form.callWindowStart} onChange={e => setForm(p => ({...p, callWindowStart: e.target.value}))} placeholder="09:00" /></label>
                <label>Window End <input value={form.callWindowEnd} onChange={e => setForm(p => ({...p, callWindowEnd: e.target.value}))} placeholder="21:00" /></label>
                <label>Timezone <input value={form.timezone} onChange={e => setForm(p => ({...p, timezone: e.target.value}))} placeholder="Asia/Dhaka" /></label>
              </div>
              <button type="submit" className="btn btnPrimary">Create Campaign</button>
            </form>
          )}

          {campaigns.length === 0 && !showForm && <p className="empty">No campaigns. Create one for batch outbound calling.</p>}

          {campaigns.map(c => (
            <div key={c.id} className={`integrationCard ${selectedCampaign?.id === c.id ? "active" : ""}`}
              style={{ border: "1px solid var(--border)", borderRadius: "8px", padding: "0.75rem", marginBottom: "0.5rem", cursor: "pointer" }}
              onClick={() => selectCampaign(c)}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <strong>{c.name}</strong>
                  <span className={`badge ${c.status === "active" ? "completed" : c.status === "paused" ? "in_progress" : "failed"}`} style={{ marginLeft: "0.5rem" }}>{c.status}</span>
                </div>
                <div style={{ display: "flex", gap: "0.25rem" }}>
                  {c.status === "draft" && <button className="btn btnPrimary" style={{ padding: "2px 8px", fontSize: "0.75rem" }} onClick={e => { e.stopPropagation(); handleStart(c.id); }}>Start</button>}
                  {c.status === "active" && <button className="btn btnSecondary" style={{ padding: "2px 8px", fontSize: "0.75rem" }} onClick={e => { e.stopPropagation(); handlePause(c.id); }}>Pause</button>}
                  <button className="btn btnDanger" style={{ padding: "2px 8px", fontSize: "0.75rem" }} onClick={e => { e.stopPropagation(); handleDelete(c.id); }}>×</button>
                </div>
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--textSecondary)", marginTop: "0.25rem" }}>
                {c.totalContacts} contacts · {c.totalCompleted} completed · Daily: {c.dailyCalled}/{c.dailyLimit} · {c.callWindowStart}-{c.callWindowEnd} {c.timezone}
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          {!selectedCampaign ? (
            <p className="empty">Select a campaign to view details.</p>
          ) : (
            <>
              <h3>{selectedCampaign.name}</h3>
              {campaignDetail && (
                <div className="statCards" style={{ marginBottom: "1rem" }}>
                  <Stat label="Total" value={campaignDetail.stats?.total || 0} />
                  <Stat label="Pending" value={campaignDetail.stats?.pending || 0} />
                  <Stat label="Called" value={campaignDetail.stats?.called || 0} />
                  <Stat label="Connected" value={campaignDetail.stats?.connected || 0} />
                  <Stat label="Completed" value={campaignDetail.stats?.completed || 0} />
                  <Stat label="Failed" value={campaignDetail.stats?.failed || 0} />
                </div>
              )}

              <label>Upload Contacts (phone, name per line)</label>
              <textarea value={contactInput} onChange={e => setContactInput(e.target.value)} rows={4} placeholder="+8801712345678, John Doe&#10;+8801812345678, Jane Smith" />
              <button className="btn btnPrimary" onClick={handleUpload} disabled={!contactInput.trim()}>Upload Contacts</button>

              {contacts.length > 0 && (
                <div style={{ maxHeight: "300px", overflow: "auto", marginTop: "1rem" }}>
                  <table style={{ fontSize: "0.8rem" }}>
                    <thead><tr><th>Phone</th><th>Name</th><th>Status</th><th>Attempts</th></tr></thead>
                    <tbody>
                      {contacts.slice(0, 50).map(c => (
                        <tr key={c.id}>
                          <td>{c.phone}</td>
                          <td>{c.name || "-"}</td>
                          <td><span className={`badge ${c.status === "completed" ? "completed" : c.status === "failed" ? "failed" : "in_progress"}`}>{c.status}</span></td>
                          <td>{c.attemptCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CrmPage({ integrations, syncLogs, cfg, toast, refresh, setSyncLogs }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ provider: "salesforce", name: "", credentials: {}, config: {} });
  const [testing, setTesting] = useState(null);
  const [syncing, setSyncing] = useState(null);

  const PROVIDER_FIELDS = {
    salesforce: [
      { key: "instanceUrl", label: "Instance URL", placeholder: "https://your-instance.salesforce.com" },
      { key: "accessToken", label: "Access Token", type: "password", placeholder: "Salesforce session token" },
      { key: "clientId", label: "Client ID", placeholder: "Connected app client ID" },
      { key: "clientSecret", label: "Client Secret", type: "password", placeholder: "Connected app client secret" },
      { key: "refreshToken", label: "Refresh Token", type: "password", placeholder: "OAuth refresh token" }
    ],
    hubspot: [
      { key: "accessToken", label: "Access Token", type: "password", placeholder: "HubSpot private app token" },
      { key: "portalId", label: "Portal ID", placeholder: "HubSpot portal/account ID" }
    ]
  };

  function getFields() {
    return PROVIDER_FIELDS[form.provider] || [];
  }

  function updateCredential(key, value) {
    setForm(p => ({ ...p, credentials: { ...p.credentials, [key]: value } }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name) return;
    try {
      await createCrmIntegration(form, cfg);
      setForm({ provider: "salesforce", name: "", credentials: {}, config: {} });
      setShowForm(false);
      toast("CRM integration created", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function handleTest(id) {
    setTesting(id);
    try {
      const result = await testCrmConnection(id, cfg);
      toast(result.ok ? "Connection successful" : `Connection failed: ${result.error}`, result.ok ? "success" : "error");
      refresh();
    } catch (err) { toast(err.message, "error"); }
    finally { setTesting(null); }
  }

  async function handleSync(id) {
    setSyncing(id);
    try {
      const result = await syncCrmContacts(id, cfg);
      toast("Sync started", "info");
      if (result.syncLogId) {
        const logs = await fetchCrmSyncLogs(id, cfg);
        setSyncLogs(p => ({ ...p, [id]: logs }));
      }
    } catch (err) { toast(err.message, "error"); }
    finally { setSyncing(null); }
  }

  async function handleDelete(id) {
    try {
      await deleteCrmIntegration(id, cfg);
      toast("Integration deleted", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  async function loadSyncLogs(id) {
    try {
      const logs = await fetchCrmSyncLogs(id, cfg);
      setSyncLogs(p => ({ ...p, [id]: logs }));
    } catch { }
  }

  useEffect(() => {
    integrations.forEach(i => loadSyncLogs(i.id));
  }, [integrations.length]);

  return (
    <div className="pageContent">
      <div className="card">
        <div className="tableHeader">
          <h3>CRM Integrations ({integrations.length})</h3>
          <button className="btn btnPrimary" onClick={() => setShowForm(!showForm)}>
            {showForm ? "Cancel" : "Add Integration"}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="form" style={{ marginBottom: "1rem" }}>
            <div className="formRow">
              <label>Provider
                <select value={form.provider} onChange={e => setForm(p => ({ ...p, provider: e.target.value, credentials: {} }))}>
                  <option value="salesforce">Salesforce</option>
                  <option value="hubspot">HubSpot</option>
                </select>
              </label>
              <label>Name
                <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Salesforce Prod" />
              </label>
            </div>
            {getFields().map(f => (
              <label key={f.key}>
                {f.label}
                <input
                  type={f.type || "text"}
                  value={form.credentials[f.key] || ""}
                  onChange={e => updateCredential(f.key, e.target.value)}
                  placeholder={f.placeholder}
                />
              </label>
            ))}
            <button type="submit" className="btn btnPrimary">Save Integration</button>
          </form>
        )}

        {integrations.length === 0 && !showForm && (
          <p className="empty">No CRM integrations. Connect to Salesforce or HubSpot to sync contacts and push call logs.</p>
        )}

        {integrations.map(integration => (
          <div key={integration.id} className="integrationCard" style={{ border: "1px solid var(--border)", borderRadius: "8px", padding: "1rem", marginBottom: "1rem" }}>
            <div className="integrationHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <div>
                <strong>{integration.name}</strong>
                <span className={`badge ${integration.status === "connected" ? "completed" : "failed"}`} style={{ marginLeft: "0.5rem" }}>
                  {integration.status}
                </span>
              </div>
              <div className="integrationActions" style={{ display: "flex", gap: "0.5rem" }}>
                <button className="btn btnSecondary" onClick={() => handleTest(integration.id)} disabled={testing === integration.id}>
                  {testing === integration.id ? "Testing..." : "Test"}
                </button>
                <button className="btn btnPrimary" onClick={() => handleSync(integration.id)} disabled={syncing === integration.id}>
                  {syncing === integration.id ? "Syncing..." : "Sync"}
                </button>
                <button className="btn btnDanger" onClick={() => handleDelete(integration.id)}>Remove</button>
              </div>
            </div>
            <div className="integrationMeta" style={{ fontSize: "0.85rem", color: "var(--textSecondary)" }}>
              <span>Provider: {integration.provider}</span>
              {integration.lastSyncAt && <span style={{ marginLeft: "1rem" }}>Last sync: {new Date(integration.lastSyncAt).toLocaleString()}</span>}
              {integration.lastSyncStatus && <span className={`badge ${integration.lastSyncStatus === "success" ? "completed" : "failed"}`} style={{ marginLeft: "0.5rem" }}>{integration.lastSyncStatus}</span>}
            </div>

            {syncLogs[integration.id] && syncLogs[integration.id].length > 0 && (
              <div style={{ marginTop: "0.75rem" }}>
                <table style={{ fontSize: "0.85rem" }}>
                  <thead>
                    <tr><th>Type</th><th>Direction</th><th>Status</th><th>Processed</th><th>Failed</th><th>Started</th></tr>
                  </thead>
                  <tbody>
                    {syncLogs[integration.id].slice(0, 5).map(log => (
                      <tr key={log.id}>
                        <td>{log.syncType}</td>
                        <td>{log.direction}</td>
                        <td><span className={`badge ${log.status === "completed" ? "completed" : log.status === "failed" ? "failed" : "in_progress"}`}>{log.status}</span></td>
                        <td>{log.recordsProcessed}</td>
                        <td>{log.recordsFailed}</td>
                        <td>{new Date(log.startedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsPage({ settings, secretsAudit, cfg, setCfg, toast, refresh }) {
  const [localCfg, setLocalCfg] = useState(cfg);
  const [localSettings, setLocalSettings] = useState(settings || {});

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      const { updateSettings } = await import("./api.js");
      await updateSettings(cfg, localSettings);
      toast("Settings saved", "success");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  }

  function handleSaveConfig(e) {
    e.preventDefault();
    setCfg(localCfg);
    setRuntimeConfig(localCfg);
    toast("Workspace config saved", "success");
  }

  return (
    <div className="pageContent">
      <div className="grid twoCol">
        <div className="card">
          <h3>Workspace Configuration</h3>
          <form onSubmit={handleSaveConfig} className="form">
            <label>API Base URL <input value={localCfg.apiBase || ""} onChange={e => setLocalCfg(p => ({...p, apiBase: e.target.value}))} placeholder="http://localhost:4000" /></label>
            <label>API Key <input type="password" value={localCfg.apiKey || ""} onChange={e => setLocalCfg(p => ({...p, apiKey: e.target.value}))} placeholder="x-api-key" /></label>
            <button type="submit" className="btn btnPrimary">Save Config</button>
          </form>
        </div>

        <div className="card">
          <h3>Compliance Settings</h3>
          <form onSubmit={handleSaveSettings} className="form">
            <label>Data Retention (days) <input type="number" value={localSettings.dataRetentionDays || 90} onChange={e => setLocalSettings(p => ({...p, dataRetentionDays: parseInt(e.target.value)}))} /></label>
            <label>Recording Consent <select value={localSettings.recordingConsentEnabled ? "true" : "false"} onChange={e => setLocalSettings(p => ({...p, recordingConsentEnabled: e.target.value === "true"}))}><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
            <label>Consent Message <input value={localSettings.recordingConsentText || ""} onChange={e => setLocalSettings(p => ({...p, recordingConsentText: e.target.value}))} placeholder="This call is being recorded..." /></label>
            <label>Locale <input value={localSettings.locale || "bn-BD"} onChange={e => setLocalSettings(p => ({...p, locale: e.target.value}))} placeholder="bn-BD" /></label>
            <button type="submit" className="btn btnPrimary">Save Settings</button>
          </form>
        </div>
      </div>

      {secretsAudit && (
        <div className="card">
          <h3>Secrets Audit</h3>
          <div className={`status ${secretsAudit.weakKeys === 0 ? "healthy" : "warning"}`}>
            {secretsAudit.weakKeys === 0 ? "All secrets OK" : `${secretsAudit.weakKeys} weak keys found`}
          </div>
          <ul className="secretsList">
            {Object.entries(secretsAudit.secrets || {}).map(([k, v]) => (
              <li key={k} className={v.status === "weak" ? "weak" : "ok"}>
                <span>{k}</span>
                <span>{v.masked || v.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
