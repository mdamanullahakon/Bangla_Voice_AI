import { normalizePhoneLoose } from "../utils/phoneBd.js";
import logger from "./logger.js";

export function validateCampaignConfig(config) {
  const errors = [];

  if (!config.name) errors.push("Campaign name is required");
  if (!config.agentId && !config.squadId) errors.push("Either agentId or squadId is required");

  if (config.dailyLimit !== undefined) {
    const limit = Number(config.dailyLimit);
    if (isNaN(limit) || limit < 1) errors.push("dailyLimit must be a positive number");
  }

  if (config.callWindowStart && !/^\d{2}:\d{2}$/.test(config.callWindowStart)) {
    errors.push("callWindowStart must be in HH:MM format");
  }
  if (config.callWindowEnd && !/^\d{2}:\d{2}$/.test(config.callWindowEnd)) {
    errors.push("callWindowEnd must be in HH:MM format");
  }

  return { valid: errors.length === 0, errors };
}

export function isInCallWindow(windowStart, windowEnd, timezone) {
  try {
    const now = new Date();
    const options = { hour12: false, hour: "2-digit", minute: "2-digit", timeZone: timezone };
    const timeStr = new Intl.DateTimeFormat("en-US", options).format(now);
    return timeStr >= windowStart && timeStr <= windowEnd;
  } catch {
    return true;
  }
}

export function isDncNumber(dncList, phone) {
  if (!dncList || !Array.isArray(dncList) || dncList.length === 0) return false;
  const normalized = normalizePhoneLoose(phone);
  return dncList.some(dnc => normalizePhoneLoose(dnc) === normalized);
}

export function selectContactsForBatch(contacts, dailyLimit, dailyCalled) {
  const remaining = dailyLimit - dailyCalled;
  if (remaining <= 0) return [];

  const pending = contacts.filter(c => c.status === "pending");
  return pending.slice(0, remaining);
}

export function getNextRetryAt(attemptCount, delayMinutes) {
  const baseDelay = delayMinutes || 60;
  const backoff = baseDelay * Math.pow(2, attemptCount - 1);
  return new Date(Date.now() + backoff * 60000).toISOString();
}

export function getCampaignStats(contacts) {
  return {
    total: contacts.length,
    pending: contacts.filter(c => c.status === "pending").length,
    calling: contacts.filter(c => c.status === "calling").length,
    called: contacts.filter(c => c.status === "called").length,
    connected: contacts.filter(c => c.status === "connected").length,
    completed: contacts.filter(c => c.status === "completed").length,
    failed: contacts.filter(c => c.status === "failed").length,
    skipped: contacts.filter(c => c.status === "skipped" || c.status === "dnc").length
  };
}
