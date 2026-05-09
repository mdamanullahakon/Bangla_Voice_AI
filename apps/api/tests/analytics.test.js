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

describe("Analytics API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /v1/analytics/timeseries returns timeseries data", async () => {
    const res = await api(app).get("/v1/analytics/timeseries");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.timeseries)).toBe(true);
    expect(res.body.days).toBeDefined();
  });

  test("GET /v1/analytics/timeseries respects days param", async () => {
    const res = await api(app).get("/v1/analytics/timeseries?days=30");
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(30);
  });

  test("GET /v1/analytics/timeseries caps at 90 days", async () => {
    const res = await api(app).get("/v1/analytics/timeseries?days=999");
    expect(res.status).toBe(200);
    expect(res.body.days).toBeLessThanOrEqual(90);
  });

  test("GET /v1/analytics/summary returns summary stats", async () => {
    const res = await api(app).get("/v1/analytics/summary");
    expect(res.status).toBe(200);
    expect(res.body.totalCalls).toBeDefined();
  });
});
