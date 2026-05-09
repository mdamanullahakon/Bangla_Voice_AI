import { createTestApp } from "../src/testApp.js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const supertestPkg = require("supertest");

const API_KEY = "test_internal_key";

function api(app) {
  const req = supertestPkg(app);
  return {
    get: (path) => req.get(path).set("x-api-key", API_KEY),
    post: (path) => req.post(path).set("x-api-key", API_KEY),
  };
}

describe("Monitors API", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("GET /v1/monitors/metrics returns metrics", async () => {
    const res = await api(app).get("/v1/monitors/metrics");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totalMonitors");
    expect(res.body).toHaveProperty("totalIssues");
    expect(res.body).toHaveProperty("openIssues");
    expect(res.body).toHaveProperty("health");
  });

  test("POST /v1/monitors creates and GET /v1/monitors lists it", async () => {
    const createRes = await api(app).post("/v1/monitors").send({ name: "Test Monitor" });
    expect(createRes.status).toBe(201);

    const listRes = await api(app).get("/v1/monitors");
    expect(listRes.status).toBe(200);
    expect(listRes.body.items.length).toBeGreaterThanOrEqual(1);
  });

  test("POST /v1/monitors/notifiers creates a notifier", async () => {
    const res = await api(app).post("/v1/monitors/notifiers").send({ name: "Email Alert", type: "email" });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe("email");
  });

  test("POST /v1/monitors requires name", async () => {
    const res = await api(app).post("/v1/monitors").send({});
    expect(res.status).toBe(400);
  });

  test("GET /v1/monitors/issues returns list", async () => {
    const res = await api(app).get("/v1/monitors/issues");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});
