import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

const errorRate = new Rate("errors");

export const options = {
  stages: [
    { duration: "30s", target: 10 },
    { duration: "1m", target: 50 },
    { duration: "2m", target: 100 },
    { duration: "1m", target: 50 },
    { duration: "30s", target: 0 }
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    errors: ["rate<0.1"]
  }
};

const BASE_URL = __ENV.API_URL || "http://localhost:4000";
const API_KEY = __ENV.API_KEY || "test_key";

export default function () {
  healthCheck();
  getAgents();
  getCalls();
  getBilling();
  sleep(1);
}

function healthCheck() {
  const res = http.get(`${BASE_URL}/health`);
  const success = check(res, {
    "health status 200": (r) => r.status === 200,
    "health ok true": (r) => JSON.parse(r.body).ok === true
  });
  errorRate.add(!success);
}

function getAgents() {
  const res = http.get(`${BASE_URL}/v1/agents`, {
    headers: { "x-api-key": API_KEY }
  });
  const success = check(res, {
    "agents status 200 or 401": (r) => r.status === 200 || r.status === 401
  });
  errorRate.add(!success);
}

function getCalls() {
  const res = http.get(`${BASE_URL}/v1/calls`, {
    headers: { "x-api-key": API_KEY }
  });
  const success = check(res, {
    "calls status 200 or 401": (r) => r.status === 200 || r.status === 401
  });
  errorRate.add(!success);
}

function getBilling() {
  const res = http.get(`${BASE_URL}/v1/billing/usage`, {
    headers: { "x-api-key": API_KEY }
  });
  const success = check(res, {
    "billing status 200 or 401": (r) => r.status === 200 || r.status === 401
  });
  errorRate.add(!success);
}
