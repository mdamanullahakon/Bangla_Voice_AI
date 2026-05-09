import { query, shouldUseMemoryFallback } from "../db.js";

const memoryNumbers = new Map();

export async function createPhoneNumber({ tenantId, provider = "twilio", phoneNumber, providerSid, agentId = null, capabilities = { voice: true, sms: true }, monthlyCost = 0 }) {
  if (shouldUseMemoryFallback()) {
    const num = {
      id: "mem-" + Date.now(),
      tenantId,
      provider,
      phoneNumber,
      providerSid,
      agentId,
      capabilities,
      status: "active",
      monthlyCost,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    memoryNumbers.set(num.id, num);
    return num;
  }

  const result = await query(
    `insert into phone_numbers (tenant_id, provider, phone_number, provider_sid, agent_id, capabilities, monthly_cost)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning *`,
    [tenantId, provider, phoneNumber, providerSid || null, agentId, JSON.stringify(capabilities), monthlyCost]
  );
  return result.rows[0];
}

export async function getPhoneNumber(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const num = memoryNumbers.get(id);
    return num && num.tenantId === tenantId ? num : null;
  }

  const result = await query(
    "select * from phone_numbers where id = $1 and tenant_id = $2",
    [id, tenantId]
  );
  return result.rows[0] || null;
}

export async function getPhoneNumberByNumber(phoneNumber, tenantId) {
  if (shouldUseMemoryFallback()) {
    return Array.from(memoryNumbers.values()).find(n => n.phoneNumber === phoneNumber && n.tenantId === tenantId) || null;
  }

  const result = await query(
    "select * from phone_numbers where phone_number = $1 and tenant_id = $2",
    [phoneNumber, tenantId]
  );
  return result.rows[0] || null;
}

export async function listPhoneNumbers(tenantId, status = null) {
  if (shouldUseMemoryFallback()) {
    let nums = Array.from(memoryNumbers.values()).filter(n => n.tenantId === tenantId);
    if (status) nums = nums.filter(n => n.status === status);
    return nums;
  }

  let sql = "select * from phone_numbers where tenant_id = $1";
  const params = [tenantId];

  if (status) {
    sql += " and status = $2";
    params.push(status);
  }

  sql += " order by created_at desc";
  const result = await query(sql, params);
  return result.rows;
}

export async function updatePhoneNumber(id, tenantId, updates) {
  if (shouldUseMemoryFallback()) {
    const num = memoryNumbers.get(id);
    if (!num || num.tenantId !== tenantId) return null;
    Object.assign(num, updates, { updatedAt: new Date().toISOString() });
    return num;
  }

  const fields = [];
  const values = [];
  let idx = 3;

  for (const [key, value] of Object.entries(updates)) {
    fields.push(`${key} = $${idx}`);
    if (key === "capabilities") {
      values.push(JSON.stringify(value));
    } else {
      values.push(value);
    }
    idx++;
  }

  fields.push("updated_at = now()");
  values.push(id, tenantId);

  const result = await query(
    `update phone_numbers set ${fields.join(", ")} where id = $${idx} and tenant_id = $${idx + 1} returning *`,
    values
  );
  return result.rows[0] || null;
}

export async function assignAgentToPhoneNumber(phoneNumberId, agentId, tenantId) {
  return updatePhoneNumber(phoneNumberId, tenantId, { agentId });
}

export async function deletePhoneNumber(id, tenantId) {
  if (shouldUseMemoryFallback()) {
    const num = memoryNumbers.get(id);
    if (!num || num.tenantId !== tenantId) return false;
    memoryNumbers.delete(id);
    return true;
  }

  const result = await query(
    "delete from phone_numbers where id = $1 and tenant_id = $2 returning id",
    [id, tenantId]
  );
  return result.rowCount > 0;
}

export async function buyTwilioNumber(tenantId, phoneNumber, agentId = null) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!accountSid || !authToken) {
    throw new Error("Twilio credentials not configured");
  }

  const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json`, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ PhoneNumber: phoneNumber }).toString()
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Failed to buy Twilio number");
  }

  const twilioData = await res.json();

  return createPhoneNumber({
    tenantId,
    provider: "twilio",
    phoneNumber: twilioData.friendly_name,
    providerSid: twilioData.sid,
    agentId,
    monthlyCost: 1.00
  });
}
