import { Router } from "express";
import { authenticateRequest, requireScope } from "../middleware/combineAuth.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { getUsageSummary } from "../repositories/billingRepo.js";
import { createCustomer, createSubscription, cancelSubscription, createCheckoutSession, getUsageCost, stripeHealth } from "../services/stripe.js";
import { query } from "../db.js";
import logger from "../services/logger.js";

export const billingRouter = Router();

billingRouter.get("/usage", authenticateRequest, requireScope("read"), async (req, res) => {
  try {
    const period = req.query.period || null;
    const data = await getUsageSummary(req.tenant.id, period);
    res.json(data);
  } catch (err) {
    logger.error({ msg: "Billing usage failed", err: err.message, tenantId: req.tenant?.id });
    res.json({ summary: { totalCost: 0, totalMinutes: 0, breakdown: {} }, details: [] });
  }
});

billingRouter.get("/usage/export", authenticateRequest, requireScope("read"), async (req, res) => {
  try {
    const period = req.query.period || null;
    const data = await getUsageSummary(req.tenant.id, period);
    const format = req.query.format || "json";

    if (format === "csv") {
      const header = "id,call_id,usage_type,units,cost,period_month,created_at\n";
      const rows = data.details.map(u => {
        return `${u.id},${u.call_id},${u.usage_type},${u.units},${u.cost},${u.period_month},${u.created_at}`;
      }).join("\n");
      res.set("Content-Type", "text/csv");
      res.set("Content-Disposition", `attachment; filename=billing-${period || "all"}.csv`);
      return res.send(header + rows);
    }
    res.json(data);
  } catch (err) {
    logger.error({ msg: "Billing export failed", err: err.message, tenantId: req.tenant?.id });
    res.json({ summary: { totalCost: 0, totalMinutes: 0, breakdown: {} }, details: [] });
  }
});

billingRouter.post("/stripe/customer", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const { email, name } = req.body;
    const customer = await createCustomer(req.user.tenantId, email, name);
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRouter.post("/stripe/subscribe", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const { priceId } = req.body;
    const result = await createSubscription(req.user.tenantId, priceId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRouter.post("/stripe/checkout", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const { priceId, returnUrl } = req.body;
    const result = await createCheckoutSession(req.user.tenantId, priceId, returnUrl);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRouter.post("/stripe/cancel", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const result = await cancelSubscription(req.user.tenantId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRouter.get("/stripe/health", authMiddleware, async (req, res) => {
  try {
    const health = await stripeHealth();
    res.json(health);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRouter.post("/stripe/webhook", async (req, res) => {
  try {
    const sig = req.headers["stripe-signature"];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!endpointSecret) {
      logger.error("[stripe] STRIPE_WEBHOOK_SECRET not configured — webhook verification disabled, rejecting all events");
      return res.status(500).json({ error: "Webhook secret not configured" });
    }

    if (!sig) {
      return res.status(401).json({ error: "Missing stripe-signature header" });
    }

    const stripeModule = await import("stripe");
    const stripeInstance = new stripeModule.default(process.env.STRIPE_SECRET_KEY);

    let event;
    try {
      const rawBody = req.rawBody || JSON.stringify(req.body);
      event = stripeInstance.webhooks.constructEvent(rawBody, sig, endpointSecret);
    } catch (verifyErr) {
      logger.error({ msg: "[stripe] Webhook signature verification failed", err: verifyErr.message });
      return res.status(400).send(`Webhook Error: ${verifyErr.message}`);
    }

    switch (event.type) {
      case "invoice.paid":
        logger.info({ msg: "[stripe] Invoice paid", stripeEventId: event.data.object.id });
        break;
      case "invoice.payment_failed":
        logger.info({ msg: "[stripe] Payment failed", stripeEventId: event.data.object.id });
        break;
      case "customer.subscription.updated":
        logger.info({ msg: "[stripe] Subscription updated", stripeEventId: event.data.object.id });
        break;
      case "customer.subscription.deleted":
        await query("UPDATE billing_subscriptions SET status = 'canceled' WHERE stripe_subscription_id = $1", [event.data.object.id]);
        break;
      default:
        logger.info({ msg: "[stripe] Unhandled event", type: event.type });
    }

    res.json({ received: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

billingRouter.get("/subscription", authMiddleware, async (req, res) => {
  try {
    const result = await query(
      "SELECT * FROM billing_subscriptions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1",
      [req.user.tenantId]
    );
    res.json(result.rows[0] || { status: "inactive" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
