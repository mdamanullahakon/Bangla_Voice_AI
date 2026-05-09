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
      "Invalid Bangladesh mobile. Use 01XXXXXXXXX or +8801XXXXXXXXX."
  };
}

/** While typing: keep digits and leading +; cap length for BD national input */
export function sanitizeBdMobileInput(value) {
  const v = String(value || "");
  if (v.startsWith("+")) {
    return `+${v.slice(1).replace(/\D/g, "").slice(0, 13)}`;
  }
  return v.replace(/\D/g, "").slice(0, 11);
}
