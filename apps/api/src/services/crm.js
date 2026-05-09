const CRM_CONNECTORS = {};

export function registerConnector(provider, connector) {
  CRM_CONNECTORS[provider] = connector;
}

export async function testConnection(provider, credentials) {
  const connector = CRM_CONNECTORS[provider];
  if (!connector) throw new Error(`Unsupported CRM provider: ${provider}`);
  return connector.test(credentials);
}

export async function syncContacts(provider, credentials, config) {
  const connector = CRM_CONNECTORS[provider];
  if (!connector) throw new Error(`Unsupported CRM provider: ${provider}`);
  return connector.fetchContacts(credentials, config);
}

export async function pushCallLog(provider, credentials, callData) {
  const connector = CRM_CONNECTORS[provider];
  if (!connector) throw new Error(`Unsupported CRM provider: ${provider}`);
  return connector.createActivity(credentials, callData);
}

export async function pushTranscript(provider, credentials, transcriptData) {
  const connector = CRM_CONNECTORS[provider];
  if (!connector) throw new Error(`Unsupported CRM provider: ${provider}`);
  return connector.createNote(credentials, transcriptData);
}

// Salesforce connector
registerConnector("salesforce", {
  async test(credentials) {
    const { instanceUrl, accessToken } = credentials;
    if (!instanceUrl || !accessToken) throw new Error("Missing Salesforce credentials");
    const res = await fetch(`${instanceUrl}/services/data/v58.0/limits`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) throw new Error(`Salesforce connection failed: ${res.status}`);
    const limits = await res.json();
    return { ok: true, apiUsage: limits.DailyApiRequests };
  },

  async fetchContacts(credentials, config) {
    const { instanceUrl, accessToken } = credentials;
    const query = config.soqlQuery || "SELECT Id, Name, Phone, Email FROM Contact WHERE Phone != null LIMIT 200";
    const res = await fetch(`${instanceUrl}/services/data/v58.0/query?q=${encodeURIComponent(query)}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) throw new Error("Salesforce query failed");
    const data = await res.json();
    return (data.records || []).map(r => ({
      externalId: r.Id,
      name: r.Name,
      phone: r.Phone,
      email: r.Email,
      raw: r
    }));
  },

  async createActivity(credentials, callData) {
    const { instanceUrl, accessToken } = credentials;
    const body = {
      Subject: `Call with ${callData.toNumber || callData.fromNumber}`,
      Description: `Duration: ${callData.durationSeconds}s\nStatus: ${callData.status}`,
      ActivityDateTime: callData.createdAt || new Date().toISOString(),
      DurationInMinutes: Math.ceil((callData.durationSeconds || 0) / 60),
      Status: "Completed",
      CallType: callData.direction === "outbound" ? "Outbound" : "Inbound",
      Phone: callData.toNumber || callData.fromNumber
    };
    if (callData.contactExternalId) {
      body.WhoId = callData.contactExternalId;
    }
    const res = await fetch(`${instanceUrl}/services/data/v58.0/sobjects/Task`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error("Failed to create Salesforce activity");
    return res.json();
  },

  async createNote(credentials, transcriptData) {
    const { instanceUrl, accessToken } = credentials;
    const body = {
      Title: `Call Transcript - ${transcriptData.callId}`,
      Body: transcriptData.content,
      ParentId: transcriptData.contactExternalId
    };
    const res = await fetch(`${instanceUrl}/services/data/v58.0/sobjects/Note`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error("Failed to create Salesforce note");
    return res.json();
  }
});

// HubSpot connector
registerConnector("hubspot", {
  async test(credentials) {
    const { accessToken } = credentials;
    if (!accessToken) throw new Error("Missing HubSpot access token");
    const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts", {
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`HubSpot connection failed: ${res.status}`);
    return { ok: true };
  },

  async fetchContacts(credentials, config) {
    const { accessToken } = credentials;
    const limit = config.limit || 100;
    const res = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts?limit=${limit}&properties=phone,email,firstname,lastname`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) throw new Error("HubSpot contacts query failed");
    const data = await res.json();
    return (data.results || []).map(r => ({
      externalId: r.id,
      name: `${r.properties.firstname || ""} ${r.properties.lastname || ""}`.trim() || r.properties.email,
      phone: r.properties.phone,
      email: r.properties.email,
      raw: r
    }));
  },

  async createActivity(credentials, callData) {
    const { accessToken } = credentials;
    const body = {
      properties: {
        hs_timestamp: callData.createdAt || new Date().toISOString(),
        hs_call_body: `Duration: ${callData.durationSeconds || 0}s | Direction: ${callData.direction || "inbound"} | Status: ${callData.status || "completed"}`,
        hs_call_duration: Math.ceil((callData.durationSeconds || 0) * 1000),
        hs_call_status: "COMPLETED",
        hs_call_title: `Call with ${callData.toNumber || callData.fromNumber}`,
        hs_call_from_number: callData.fromNumber || "",
        hs_call_to_number: callData.toNumber || ""
      }
    };
    const res = await fetch("https://api.hubapi.com/crm/v3/objects/calls", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error("Failed to create HubSpot call activity");
    return res.json();
  },

  async createNote(credentials, transcriptData) {
    const { accessToken } = credentials;
    const body = {
      properties: {
        hs_timestamp: new Date().toISOString(),
        hs_note_body: transcriptData.content
      }
    };
    if (transcriptData.contactExternalId) {
      body.associations = [{
        to: { id: transcriptData.contactExternalId },
        types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 202 }]
      }];
    }
    const res = await fetch("https://api.hubapi.com/crm/v3/objects/notes", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error("Failed to create HubSpot note");
    return res.json();
  }
});
