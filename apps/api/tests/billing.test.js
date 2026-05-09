import { createTestApp } from "../src/testApp.js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const supertestPkg = require("supertest");

const API_KEY = "test_internal_key";

function api(app) {
  const req = supertestPkg(app);
  return {
    get: (path) => req.get(path).set("x-api-key", API_KEY),
  };
}

describe("Billing API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /v1/billing/usage returns usage summary", async () => {
    const res = await api(app).get("/v1/billing/usage");
    expect(res.status).toBe(200);
    expect(res.body.summary).toBeDefined();
  });

  test("GET /v1/billing/usage/export returns CSV format", async () => {
    const res = await api(app).get("/v1/billing/usage/export?format=csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
  });

  test("GET /v1/billing/subscription returns status", async () => {
    const res = await api(app).get("/v1/billing/subscription");
    expect([200, 401]).toContain(res.status);
  });
});
