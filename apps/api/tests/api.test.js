import { createTestApp } from "../src/testApp.js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const supertestPkg = require("supertest");

const TENANT_ID = "default-tenant-0000";
const API_KEY = "test_internal_key";

function api(app) {
  const req = supertestPkg(app);
  return {
    get: (path) => req.get(path).set("x-api-key", API_KEY),
    post: (path) => req.post(path).set("x-api-key", API_KEY),
    put: (path) => req.put(path).set("x-api-key", API_KEY),
    patch: (path) => req.patch(path).set("x-api-key", API_KEY),
    delete: (path) => req.delete(path).set("x-api-key", API_KEY)
  };
}

describe("Health & System Routes", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /health returns service info", async () => {
    const res = await supertestPkg(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe("bangla-voice-api");
  });

  test("GET /v1/bootstrap returns platform info", async () => {
    const res = await supertestPkg(app).get("/v1/bootstrap");
    expect(res.status).toBe(200);
    expect(res.body.message).toBeDefined();
  });

  test("GET /v1/readiness returns readiness report", async () => {
    const res = await supertestPkg(app).get("/v1/readiness");
    expect(res.status).toBe(200);
    expect(res.body.score).toBeDefined();
  });
});

describe("Agents CRUD", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/agents creates an agent", async () => {
    const res = await api(app).post("/v1/agents").send({
      name: "Test Agent",
      language: "bn-BD",
      model: "gpt-4o-mini",
      systemPrompt: "You are a test agent"
    });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Test Agent");
    expect(res.body.id).toBeDefined();
  });

  test("GET /v1/agents lists agents", async () => {
    const res = await api(app).get("/v1/agents");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  test("GET /v1/agents/:id returns agent", async () => {
    const createRes = await api(app).post("/v1/agents").send({ name: "Single Agent" });
    const res = await api(app).get(`/v1/agents/${createRes.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Single Agent");
  });

  test("PATCH /v1/agents/:id updates agent", async () => {
    const createRes = await api(app).post("/v1/agents").send({ name: "Update Me" });
    const res = await api(app).patch(`/v1/agents/${createRes.body.id}`).send({ name: "Updated" });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated");
  });

  test("DELETE /v1/agents/:id deletes agent", async () => {
    const createRes = await api(app).post("/v1/agents").send({ name: "Delete Me" });
    const res = await api(app).delete(`/v1/agents/${createRes.body.id}`);
    expect(res.status).toBe(204);
  });

  test("POST /v1/agents validates required fields", async () => {
    const res = await api(app).post("/v1/agents").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  test("GET /v1/agents returns 401 without API key", async () => {
    const res = await supertestPkg(app).get("/v1/agents");
    expect(res.status).toBe(401);
  });
});

describe("Calls API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /v1/calls returns empty list", async () => {
    const res = await api(app).get("/v1/calls");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  test("POST /v1/calls/outbound validates phone number", async () => {
    const res = await api(app).post("/v1/calls/outbound").send({ toNumber: "invalid" });
    expect(res.status).toBe(400);
  });

  test("POST /v1/calls/outbound creates call session with valid BD number", async () => {
    const res = await api(app).post("/v1/calls/outbound").send({ toNumber: "01712345678" });
    expect(res.status).toBe(201);
    expect(res.body.accepted).toBe(true);
    expect(res.body.normalizedTo).toBe("+8801712345678");
  });

  test("POST /v1/calls/outbound requires toNumber", async () => {
    const res = await api(app).post("/v1/calls/outbound").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("toNumber is required.");
  });
});

describe("Webhooks API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/webhooks/telephony/twiml/outbound returns TwiML", async () => {
    const res = await supertestPkg(app).post("/v1/webhooks/telephony/twiml/outbound");
    expect(res.status).toBe(200);
    expect(res.get("Content-Type")).toContain("text/xml");
    expect(res.text).toContain("<Response>");
    expect(res.text).toContain("<Say");
  });

  test("POST /v1/webhooks/telephony/inbound creates call session", async () => {
    const res = await supertestPkg(app).post("/v1/webhooks/telephony/inbound")
      .send({ CallSid: "test-sid-123", From: "+8801712345678", To: "+8801987654321" });
    expect(res.status).toBe(200);
    expect(res.get("Content-Type")).toContain("text/xml");
    expect(res.text).toContain("<Response>");
  });

  test("POST /v1/webhooks/telephony/status handles duplicate gracefully", async () => {
    await supertestPkg(app).post("/v1/webhooks/telephony/inbound")
      .send({ CallSid: "dup-test-sid", From: "+8801712345678", To: "+8801987654321" });
    const res = await supertestPkg(app).post("/v1/webhooks/telephony/status")
      .send({ CallSid: "dup-test-sid", CallStatus: "completed" });
    expect([200, 404]).toContain(res.status);
  });
});

describe("Tools API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/tools creates a tool", async () => {
    const res = await api(app).post("/v1/tools").send({
      name: "fetch-order",
      type: "apiRequest",
      description: "Fetches order status"
    });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("fetch-order");
  });

  test("GET /v1/tools lists tools", async () => {
    const res = await api(app).get("/v1/tools");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  test("DELETE /v1/tools/:id deletes tool", async () => {
    const createRes = await api(app).post("/v1/tools").send({ name: "temp-tool", type: "apiRequest" });
    const res = await api(app).delete(`/v1/tools/${createRes.body.id}`);
    expect(res.status).toBe(204);
  });
});

describe("Knowledge Bases API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/knowledge/bases creates a knowledge base", async () => {
    const res = await api(app).post("/v1/knowledge/bases").send({
      name: "Product Manual",
      description: "Product documentation"
    });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Product Manual");
  });

  test("GET /v1/knowledge/bases lists knowledge bases", async () => {
    const res = await api(app).get("/v1/knowledge/bases");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});

describe("Phone Numbers API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/phone-numbers creates a phone number", async () => {
    const res = await api(app).post("/v1/phone-numbers").send({
      phoneNumber: "+8801900000001",
      provider: "twilio"
    });
    expect(res.status).toBe(201);
    expect(res.body.phoneNumber).toBe("+8801900000001");
  });

  test("GET /v1/phone-numbers lists phone numbers", async () => {
    const res = await api(app).get("/v1/phone-numbers");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});

describe("Simulations API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/simulations creates a simulation", async () => {
    const res = await api(app).post("/v1/simulations").send({ name: "Test Booking Flow" });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Test Booking Flow");
  });

  test("GET /v1/simulations lists simulations", async () => {
    const res = await api(app).get("/v1/simulations");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});

describe("Monitors API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/monitors creates a monitor", async () => {
    const res = await api(app).post("/v1/monitors").send({ name: "Error Rate Monitor" });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Error Rate Monitor");
  });

  test("POST /v1/monitors/notifiers creates a notifier", async () => {
    const res = await api(app).post("/v1/monitors/notifiers").send({ name: "Slack Alerts", type: "slack" });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe("slack");
  });

  test("GET /v1/monitors/metrics returns metrics", async () => {
    const res = await api(app).get("/v1/monitors/metrics");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totalMonitors");
  });
});

describe("Settings & Billing API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /v1/settings returns tenant settings", async () => {
    const res = await api(app).get("/v1/settings");
    expect(res.status).toBe(200);
  });

  test("PUT /v1/settings updates tenant settings", async () => {
    const res = await api(app).put("/v1/settings").send({ dataRetentionDays: 60 });
    expect(res.status).toBe(200);
  });

  test("GET /v1/billing/usage returns usage summary", async () => {
    const res = await api(app).get("/v1/billing/usage");
    expect(res.status).toBe(200);
    expect(res.body.summary).toBeDefined();
  });

  test("GET /v1/settings/audit/secrets returns audit", async () => {
    const res = await api(app).get("/v1/settings/audit/secrets");
    expect(res.status).toBe(200);
    expect(res.body.secrets).toBeDefined();
  });
});

describe("Error Handling", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("404 for unknown routes", async () => {
    const res = await api(app).get("/v1/nonexistent");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Route not found");
  });

  test("401 for missing API key on protected routes", async () => {
    const res = await supertestPkg(app).get("/v1/agents");
    expect(res.status).toBe(401);
  });
});
