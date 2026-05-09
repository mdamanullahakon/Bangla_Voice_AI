function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required for Twilio outbound.`);
  }
  return value;
}

function getOptionalEnv(name) {
  return process.env[name] || null;
}

function toFormBody(payload) {
  return new URLSearchParams(payload).toString();
}

function getTwilioAuthHeader() {
  const sid = getRequiredEnv("TWILIO_ACCOUNT_SID");
  const token = getRequiredEnv("TWILIO_AUTH_TOKEN");
  const encoded = Buffer.from(`${sid}:${token}`, "utf-8").toString("base64");
  return `Basic ${encoded}`;
}

function getBaseUrl() {
  const sid = getRequiredEnv("TWILIO_ACCOUNT_SID");
  return `https://api.twilio.com/2010-04-01/Accounts/${sid}`;
}

export function isTwilioOutboundConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER &&
      process.env.TWILIO_OUTBOUND_TWIML_URL
  );
}

export async function createTwilioOutboundCall({ toNumber, twimlUrl, statusCallbackUrl }) {
  const fromNumber = getRequiredEnv("TWILIO_FROM_NUMBER");
  const defaultTwimlUrl = twimlUrl || getRequiredEnv("TWILIO_OUTBOUND_TWIML_URL");
  const statusCallbackMethod =
    getOptionalEnv("TWILIO_STATUS_CALLBACK_METHOD") || "POST";

  const body = {
    To: toNumber,
    From: fromNumber,
    Url: defaultTwimlUrl
  };

  if (statusCallbackUrl) {
    body.StatusCallback = statusCallbackUrl;
    body.StatusCallbackMethod = statusCallbackMethod;
    body.StatusCallbackEvent = "initiated ringing answered completed";
  }

  const response = await fetch(`${getBaseUrl()}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: getTwilioAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: toFormBody(body)
  });

  if (!response.ok) {
    let details = `Twilio API error: ${response.status}`;
    try {
      const payload = await response.json();
      if (payload?.message) details = payload.message;
    } catch {
      // ignore parsing errors
    }
    throw new Error(details);
  }

  return response.json();
}
