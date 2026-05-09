import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import {
  createPhoneNumber,
  getPhoneNumber,
  getPhoneNumberByNumber,
  listPhoneNumbers,
  updatePhoneNumber,
  assignAgentToPhoneNumber,
  deletePhoneNumber,
  buyTwilioNumber
} from "../repositories/phoneNumbersRepo.js";

export const phoneNumbersRouter = Router();
phoneNumbersRouter.use(authenticateRequest);

phoneNumbersRouter.post("/", requireScope("write"), async (req, res) => {
  const { phoneNumber, provider, providerSid, agentId, capabilities, monthlyCost } = req.body;
  if (!phoneNumber) return res.status(400).json({ error: "phoneNumber is required" });

  const num = await createPhoneNumber({
    tenantId: req.tenant.id,
    provider: provider || "twilio",
    phoneNumber,
    providerSid,
    agentId,
    capabilities,
    monthlyCost
  });

  res.status(201).json(num);
});

phoneNumbersRouter.post("/buy", requireScope("write"), async (req, res) => {
  const { phoneNumber, agentId } = req.body;
  if (!phoneNumber) return res.status(400).json({ error: "phoneNumber is required" });

  try {
    const num = await buyTwilioNumber(req.tenant.id, phoneNumber, agentId);
    res.status(201).json(num);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

phoneNumbersRouter.get("/", requireScope("read"), async (req, res) => {
  const status = req.query.status || null;
  const numbers = await listPhoneNumbers(req.tenant.id, status);
  res.json({ items: numbers });
});

phoneNumbersRouter.get("/:id", requireScope("read"), async (req, res) => {
  const num = await getPhoneNumber(req.params.id, req.tenant.id);
  if (!num) return res.status(404).json({ error: "Phone number not found" });
  res.json(num);
});

phoneNumbersRouter.patch("/:id", requireScope("write"), async (req, res) => {
  const num = await updatePhoneNumber(req.params.id, req.tenant.id, req.body);
  if (!num) return res.status(404).json({ error: "Phone number not found" });
  res.json(num);
});

phoneNumbersRouter.post("/:id/assign-agent", requireScope("write"), async (req, res) => {
  const { agentId } = req.body;
  if (!agentId) return res.status(400).json({ error: "agentId is required" });

  const num = await assignAgentToPhoneNumber(req.params.id, agentId, req.tenant.id);
  if (!num) return res.status(404).json({ error: "Phone number not found" });
  res.json(num);
});

phoneNumbersRouter.delete("/:id", requireScope("write"), async (req, res) => {
  const deleted = await deletePhoneNumber(req.params.id, req.tenant.id);
  if (!deleted) return res.status(404).json({ error: "Phone number not found" });
  res.status(204).send();
});
