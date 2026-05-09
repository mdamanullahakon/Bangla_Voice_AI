/**
 * Bangladesh mobile → E.164 (+8801XXXXXXXXX).
 * Accepts: 01XXXXXXXXX, 1XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX
 */

const BD_MOBILE_DIGITS = /^8801[3-9]\d{8}$/;
const BD_NATIONAL = /^01[3-9]\d{8}$/;
const BD_SHORT = /^1[3-9]\d{8}$/;

export function normalizeBangladeshMobile(raw) {
  if (raw == null || typeof raw !== "string") {
    return { ok: false, error: "Phone number is required." };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Phone number is required." };
  }

  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    digits = trimmed.slice(1).replace(/\D/g, "");
  }

  if (BD_NATIONAL.test(digits)) {
    return { ok: true, e164: `+880${digits.slice(1)}` };
  }

  if (BD_SHORT.test(digits)) {
    return { ok: true, e164: `+880${digits}` };
  }

  if (BD_MOBILE_DIGITS.test(digits)) {
    return { ok: true, e164: `+${digits}` };
  }

  return {
    ok: false,
    error:
      "Invalid Bangladesh mobile. Use 01XXXXXXXXX, 1XXXXXXXXX, or +8801XXXXXXXXX."
  };
}

export function normalizePhoneLoose(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed || trimmed === "unknown") {
    return trimmed || "unknown";
  }
  const result = normalizeBangladeshMobile(trimmed);
  if (result.ok) return result.e164;
  return trimmed;
}

function isE164International(value) {
  return /^\+[1-9]\d{7,14}$/.test(value);
}

export function normalizeOutboundToNumber(raw, options = {}) {
  const { allowInternational = false } = options;
  const bd = normalizeBangladeshMobile(raw);
  if (bd.ok) {
    return { ok: true, e164: bd.e164, region: "BD" };
  }

  if (!allowInternational) {
    return { ok: false, error: bd.error };
  }

  const trimmed = String(raw || "").trim();
  const compact = trimmed.replace(/[^\d+]/g, "");
  if (!compact.startsWith("+")) {
    return {
      ok: false,
      error: "International numbers must use E.164 with a leading +."
    };
  }

  if (!isE164International(compact)) {
    return { ok: false, error: "Invalid E.164 phone number." };
  }

  return { ok: true, e164: compact, region: "INTL" };
}
