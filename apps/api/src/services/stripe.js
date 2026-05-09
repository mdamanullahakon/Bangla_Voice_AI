import Stripe from "stripe";
import { query } from "../db.js";

let stripeClient = null;

export function getStripeClient() {
  if (stripeClient) return stripeClient;

  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) {
    throw new Error("STRIPE_SECRET_KEY not configured");
  }

  stripeClient = new Stripe(apiKey, { apiVersion: "2024-12-18.acacia" });
  return stripeClient;
}

export async function createCustomer(tenantId, email, name) {
  const stripe = getStripeClient();

  const customer = await stripe.customers.create({
    email,
    name,
    metadata: { tenantId }
  });

  await query(
    `INSERT INTO billing_customers (tenant_id, stripe_customer_id, email, name)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id) DO UPDATE SET stripe_customer_id = $2, email = $3, name = $4`,
    [tenantId, customer.id, email, name]
  );

  return customer;
}

export async function createSubscription(tenantId, priceId) {
  const stripe = getStripeClient();

  const customerResult = await query(
    "SELECT stripe_customer_id FROM billing_customers WHERE tenant_id = $1",
    [tenantId]
  );

  if (customerResult.rows.length === 0) {
    throw new Error("Customer not found. Create customer first.");
  }

  const customerId = customerResult.rows[0].stripe_customer_id;

  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    payment_behavior: "default_incomplete",
    expand: ["latest_invoice.payment_intent"]
  });

  await query(
    `INSERT INTO billing_subscriptions (tenant_id, stripe_subscription_id, status, price_id)
     VALUES ($1, $2, $3, $4)`,
    [tenantId, subscription.id, subscription.status, priceId]
  );

  return {
    subscription,
    clientSecret: subscription.latest_invoice?.payment_intent?.client_secret
  };
}

export async function cancelSubscription(tenantId) {
  const stripe = getStripeClient();

  const subResult = await query(
    "SELECT stripe_subscription_id FROM billing_subscriptions WHERE tenant_id = $1 AND status = 'active'",
    [tenantId]
  );

  if (subResult.rows.length === 0) {
    throw new Error("No active subscription found");
  }

  const subscriptionId = subResult.rows[0].stripe_subscription_id;

  const subscription = await stripe.subscriptions.cancel(subscriptionId);

  await query(
    "UPDATE billing_subscriptions SET status = 'canceled' WHERE stripe_subscription_id = $1",
    [subscriptionId]
  );

  return subscription;
}

export async function createCheckoutSession(tenantId, priceId, returnUrl) {
  const stripe = getStripeClient();

  const customerResult = await query(
    "SELECT stripe_customer_id FROM billing_customers WHERE tenant_id = $1",
    [tenantId]
  );

  if (customerResult.rows.length === 0) {
    throw new Error("Customer not found");
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerResult.rows[0].stripe_customer_id,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${returnUrl}/billing?success=true`,
    cancel_url: `${returnUrl}/billing?canceled=true`
  });

  return { url: session.url, sessionId: session.id };
}

export async function getUsageCost(tenantId, periodMonth) {
  const result = await query(
    `SELECT usage_type, SUM(units) as total_units, SUM(cost) as total_cost
     FROM usage_metering
     WHERE tenant_id = $1 AND period_month = $2
     GROUP BY usage_type`,
    [tenantId, periodMonth]
  );

  return result.rows;
}

export async function recordUsage(tenantId, callId, usageType, units, cost) {
  const periodMonth = new Date().toISOString().slice(0, 7);

  await query(
    `INSERT INTO usage_metering (tenant_id, call_id, usage_type, units, cost, period_month)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [tenantId, callId, usageType, units, cost, periodMonth]
  );
}

export async function stripeHealth() {
  try {
    const apiKey = process.env.STRIPE_SECRET_KEY;
    if (!apiKey) return { status: "unconfigured" };

    const stripe = getStripeClient();
    const balance = await stripe.balance.retrieve();
    return { status: "healthy", available: balance.available };
  } catch (err) {
    return { status: "error", message: err.message };
  }
}
