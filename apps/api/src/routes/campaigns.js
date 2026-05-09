import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { auditLog } from "../services/auditLog.js";
import { normalizePhoneLoose } from "../utils/phoneBd.js";
import {
  createCampaign, listCampaigns, getCampaign, updateCampaign, deleteCampaign,
  addCampaignContacts, listCampaignContacts, updateContactStatus, getCampaignStats
} from "../repositories/campaignRepo.js";
import { validateCampaignConfig, isInCallWindow, isDncNumber } from "../services/campaign.js";
import logger from "../services/logger.js";

export const campaignsRouter = Router();
campaignsRouter.use(authenticateRequest);

campaignsRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const validation = validateCampaignConfig(req.body);
    if (!validation.valid) return res.status(400).json({ error: validation.errors.join("; ") });

    const campaign = await createCampaign({ tenantId: req.tenant.id, ...req.body });
    await auditLog(req.tenant.id, req.user?.id, "campaign.create", `campaign:${campaign.id}`, { name: campaign.name });
    res.status(201).json(campaign);
  } catch (err) {
    logger.error({ msg: "[campaigns] Create failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to create campaign." });
  }
});

campaignsRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    const campaigns = await listCampaigns(req.tenant.id);
    res.json({ items: campaigns });
  } catch (err) {
    res.status(500).json({ error: "Failed to list campaigns." });
  }
});

campaignsRouter.get("/:id", requireScope("read"), async (req, res) => {
  try {
    const campaign = await getCampaign(req.params.id, req.tenant.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    res.json(campaign);
  } catch (err) {
    res.status(500).json({ error: "Failed to get campaign." });
  }
});

campaignsRouter.patch("/:id", requireScope("write"), async (req, res) => {
  try {
    const campaign = await updateCampaign(req.params.id, req.tenant.id, req.body);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    res.json(campaign);
  } catch (err) {
    res.status(500).json({ error: "Failed to update campaign." });
  }
});

campaignsRouter.delete("/:id", requireScope("write"), async (req, res) => {
  try {
    const deleted = await deleteCampaign(req.params.id, req.tenant.id);
    if (!deleted) return res.status(404).json({ error: "Campaign not found" });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete campaign." });
  }
});

campaignsRouter.post("/:id/contacts", requireScope("write"), async (req, res) => {
  try {
    const campaign = await getCampaign(req.params.id, req.tenant.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });

    const { contacts } = req.body;
    if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
      return res.status(400).json({ error: "contacts array required" });
    }

    const normalized = contacts.map(c => ({
      ...c,
      phone: normalizePhoneLoose(c.phone),
      dncSkipped: isDncNumber(campaign.dncListed, c.phone)
    }));

    const valid = normalized.filter(c => c.phone && !c.dncSkipped);
    const added = await addCampaignContacts(req.params.id, req.tenant.id, valid);

    await auditLog(req.tenant.id, req.user?.id, "campaign.upload", `campaign:${campaign.id}`, { count: added.length, skipped: normalized.length - valid.length });
    res.status(201).json({ added: added.length, skipped: normalized.length - valid.length });
  } catch (err) {
    logger.error({ msg: "[campaigns] Add contacts failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to add contacts." });
  }
});

campaignsRouter.get("/:id/contacts", requireScope("read"), async (req, res) => {
  try {
    const contacts = await listCampaignContacts(req.params.id, req.tenant.id, req.query.status);
    res.json({ items: contacts });
  } catch (err) {
    res.status(500).json({ error: "Failed to list contacts." });
  }
});

campaignsRouter.get("/:id/stats", requireScope("read"), async (req, res) => {
  try {
    const campaign = await getCampaign(req.params.id, req.tenant.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    const stats = await getCampaignStats(req.params.id, req.tenant.id);
    res.json({ campaign, stats });
  } catch (err) {
    res.status(500).json({ error: "Failed to get stats." });
  }
});

campaignsRouter.post("/:id/start", requireScope("write"), async (req, res) => {
  try {
    const campaign = await getCampaign(req.params.id, req.tenant.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    if (campaign.status !== "draft" && campaign.status !== "paused") {
      return res.status(400).json({ error: `Cannot start campaign in status: ${campaign.status}` });
    }
    const updated = await updateCampaign(req.params.id, req.tenant.id, { status: "active" });
    await auditLog(req.tenant.id, req.user?.id, "campaign.start", `campaign:${campaign.id}`, {});
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Failed to start campaign." });
  }
});

campaignsRouter.post("/:id/pause", requireScope("write"), async (req, res) => {
  try {
    const campaign = await getCampaign(req.params.id, req.tenant.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    if (campaign.status !== "active") return res.status(400).json({ error: "Campaign is not active" });
    const updated = await updateCampaign(req.params.id, req.tenant.id, { status: "paused" });
    await auditLog(req.tenant.id, req.user?.id, "campaign.pause", `campaign:${campaign.id}`, {});
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Failed to pause campaign." });
  }
});
