import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { auditLog } from "../services/auditLog.js";
import {
  createIntegration, listIntegrations, getIntegration,
  updateIntegration, deleteIntegration,
  createSyncLog, completeSyncLog, listSyncLogs
} from "../repositories/crmRepo.js";
import { testConnection, syncContacts } from "../services/crm.js";
import logger from "../services/logger.js";

export const crmRouter = Router();
crmRouter.use(authenticateRequest);

crmRouter.post("/", requireScope("write"), async (req, res) => {
  try {
    const { provider, name, credentials, config } = req.body;
    if (!provider || !name) {
      return res.status(400).json({ error: "provider and name are required" });
    }

    const integration = await createIntegration({
      tenantId: req.tenant.id,
      provider: provider.toLowerCase(),
      name,
      credentials: credentials || {},
      config: config || {}
    });

    await auditLog(req.tenant.id, req.user?.id, "crm.create", `crm:${integration.id}`, { provider });

    res.status(201).json(integration);
  } catch (err) {
    logger.error({ msg: "[crm] Create failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to create CRM integration." });
  }
});

crmRouter.get("/", requireScope("read"), async (req, res) => {
  try {
    const integrations = await listIntegrations(req.tenant.id);
    res.json({ items: integrations });
  } catch (err) {
    logger.error({ msg: "[crm] List failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to list CRM integrations." });
  }
});

crmRouter.get("/:id", requireScope("read"), async (req, res) => {
  try {
    const integration = await getIntegration(req.params.id, req.tenant.id);
    if (!integration) return res.status(404).json({ error: "Integration not found" });
    res.json(integration);
  } catch (err) {
    logger.error({ msg: "[crm] Get failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to get CRM integration." });
  }
});

crmRouter.patch("/:id", requireScope("write"), async (req, res) => {
  try {
    const integration = await updateIntegration(req.params.id, req.tenant.id, req.body);
    if (!integration) return res.status(404).json({ error: "Integration not found" });
    await auditLog(req.tenant.id, req.user?.id, "crm.update", `crm:${integration.id}`, {});
    res.json(integration);
  } catch (err) {
    logger.error({ msg: "[crm] Update failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to update CRM integration." });
  }
});

crmRouter.delete("/:id", requireScope("write"), async (req, res) => {
  try {
    const deleted = await deleteIntegration(req.params.id, req.tenant.id);
    if (!deleted) return res.status(404).json({ error: "Integration not found" });
    await auditLog(req.tenant.id, req.user?.id, "crm.delete", `crm:${req.params.id}`, {});
    res.status(204).send();
  } catch (err) {
    logger.error({ msg: "[crm] Delete failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to delete CRM integration." });
  }
});

crmRouter.post("/:id/test", requireScope("write"), async (req, res) => {
  try {
    const integration = await getIntegration(req.params.id, req.tenant.id);
    if (!integration) return res.status(404).json({ error: "Integration not found" });

    const result = await testConnection(integration.provider, integration.credentials);
    if (result.ok) {
      await updateIntegration(req.params.id, req.tenant.id, { status: "connected" });
    }
    res.json(result);
  } catch (err) {
    logger.error({ msg: "[crm] Test failed", err: err.message, tenantId: req.tenant?.id });
    res.json({ ok: false, error: err.message });
  }
});

crmRouter.post("/:id/sync", requireScope("write"), async (req, res) => {
  try {
    const integration = await getIntegration(req.params.id, req.tenant.id);
    if (!integration) return res.status(404).json({ error: "Integration not found" });

    const syncLog = await createSyncLog({
      integrationId: integration.id,
      tenantId: req.tenant.id,
      syncType: req.body.type || "contacts",
      direction: "import"
    });

    syncContacts(integration.provider, integration.credentials, integration.config)
      .then(async (contacts) => {
        await completeSyncLog(syncLog.id, req.tenant.id, {
          status: "completed",
          recordsProcessed: contacts.length,
          recordsFailed: 0
        });
        await updateIntegration(integration.id, req.tenant.id, {
          lastSyncAt: new Date().toISOString(),
          lastSyncStatus: "success"
        });
      })
      .catch(async (err) => {
        logger.error({ msg: "[crm] Sync error", err: err.message, tenantId: req.tenant?.id });
        await completeSyncLog(syncLog.id, req.tenant.id, {
          status: "failed",
          recordsProcessed: 0,
          recordsFailed: 0,
          errorDetails: { message: err.message }
        });
        await updateIntegration(integration.id, req.tenant.id, {
          lastSyncAt: new Date().toISOString(),
          lastSyncStatus: "failed"
        });
      });

    res.status(202).json({ syncLogId: syncLog.id, message: "Sync started" });
  } catch (err) {
    logger.error({ msg: "[crm] Sync trigger failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to start sync." });
  }
});

crmRouter.get("/:id/sync-logs", requireScope("read"), async (req, res) => {
  try {
    const integration = await getIntegration(req.params.id, req.tenant.id);
    if (!integration) return res.status(404).json({ error: "Integration not found" });

    const logs = await listSyncLogs(req.params.id, req.tenant.id);
    res.json({ items: logs });
  } catch (err) {
    logger.error({ msg: "[crm] Sync logs failed", err: err.message, tenantId: req.tenant?.id });
    res.status(500).json({ error: "Failed to list sync logs." });
  }
});
