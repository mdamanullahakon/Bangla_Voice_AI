import { createTestApp } from "../src/testApp.js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const supertestPkg = require("supertest");

const API_KEY = "test_internal_key";

describe("Auth Routes", () => {
  let app;

  beforeAll(() => { app = createTestApp(); });

  test("POST /v1/auth/signup creates user", async () => {
    const res = await supertestPkg(app)
      .post("/v1/auth/signup")
      .send({ email: "test@test.com", password: "password123", name: "Test" });
    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.accessToken).toBeDefined();
  });

  test("POST /v1/auth/signup rejects missing fields", async () => {
    const res = await supertestPkg(app).post("/v1/auth/signup").send({});
    expect(res.status).toBe(400);
  });

  test("POST /v1/auth/signup rejects short password", async () => {
    const res = await supertestPkg(app)
      .post("/v1/auth/signup")
      .send({ email: "test2@test.com", password: "short", name: "Test" });
    expect(res.status).toBe(400);
  });

  test("POST /v1/auth/login with valid credentials", async () => {
    await supertestPkg(app)
      .post("/v1/auth/signup")
      .send({ email: "login@test.com", password: "password123", name: "Login" });

    const res = await supertestPkg(app)
      .post("/v1/auth/login")
      .send({ email: "login@test.com", password: "password123" });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  test("POST /v1/auth/login with wrong password returns 401", async () => {
    const res = await supertestPkg(app)
      .post("/v1/auth/login")
      .send({ email: "test@test.com", password: "wrongpass" });
    expect(res.status).toBe(401);
  });

  test("POST /v1/auth/logout clears session", async () => {
    const signup = await supertestPkg(app)
      .post("/v1/auth/signup")
      .send({ email: "logout@test.com", password: "password123", name: "Logout" });

    const res = await supertestPkg(app)
      .post("/v1/auth/logout")
      .set("Authorization", `Bearer ${signup.body.accessToken}`);
    expect(res.status).toBe(200);
  });

  test("GET /v1/auth/me returns 401 without token", async () => {
    const res = await supertestPkg(app).get("/v1/auth/me");
    expect(res.status).toBe(401);
  });

  test("GET /v1/auth/me returns user with valid token", async () => {
    const signup = await supertestPkg(app)
      .post("/v1/auth/signup")
      .send({ email: "me@test.com", password: "password123", name: "Me" });

    const res = await supertestPkg(app)
      .get("/v1/auth/me")
      .set("Authorization", `Bearer ${signup.body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("me@test.com");
  });

  test("POST /v1/auth/forgot-password accepts valid email", async () => {
    const res = await supertestPkg(app)
      .post("/v1/auth/forgot-password")
      .send({ email: "test@test.com" });
    expect(res.status).toBe(200);
  });
});
