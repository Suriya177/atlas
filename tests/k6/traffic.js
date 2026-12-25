// Models the request mix in docs/capacity.md: 80% catalog, 12% orders (mostly
// status reads), 8% profile. Local results say nothing about AWS capacity.
import { check } from "k6";
import http from "k6/http";

const API = __ENV.API || "http://localhost:8080";
const ISSUER = __ENV.ISSUER || "http://localhost:9000";
const RATE = Number(__ENV.RATE || 20);

export const options = {
  scenarios: {
    traffic: { executor: "constant-arrival-rate", rate: RATE, timeUnit: "1s", duration: __ENV.DURATION || "1m", preAllocatedVUs: 50 },
  },
  thresholds: {
    "http_req_duration{kind:catalog}": ["p(95)<200"],
    "http_req_duration{kind:create_order}": ["p(95)<800"],
    checks: ["rate>0.99"],
  },
};

export function setup() {
  const token = http.post(`${ISSUER}/test/token?email=customer@example.com`).json("access_token");
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  http.put(`${API}/v1/me`, "{}", { headers });
  const products = http.get(`${API}/v1/products?limit=100`).json("items").filter((p) => p.available > 100);
  return { headers, ids: products.map((p) => p.id) };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export default function ({ headers, ids }) {
  const roll = Math.random() * 100;
  let response;
  if (roll < 80) {
    const path = Math.random() < 0.3 ? "/v1/products?limit=20" : `/v1/products/${pick(ids)}`;
    response = http.get(`${API}${path}`, { tags: { kind: "catalog" } });
  } else if (roll < 81) {
    const body = JSON.stringify({
      items: [{ productId: pick(ids), quantity: 1 }],
      shippingAddress: { name: "Load Test", line1: "1 Example Street", city: "Sample", postalCode: "00000", country: "IN" },
    });
    const key = `k6-${__VU}-${__ITER}-${Date.now()}`;
    response = http.post(`${API}/v1/orders`, body, {
      headers: { ...headers, "idempotency-key": key },
      tags: { kind: "create_order" },
      // Stock can run out during a long run.
      responseCallback: http.expectedStatuses(201, 202, 409),
    });
    check(response, { "order handled": (r) => [201, 202, 409].includes(r.status) });
    return;
  } else if (roll < 92) {
    response = http.get(`${API}/v1/orders?limit=10`, { headers, tags: { kind: "orders" } });
  } else {
    response = http.get(`${API}/v1/me`, { headers, tags: { kind: "profile" } });
  }
  check(response, { ok: (r) => r.status === 200 });
}
