const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const test = require("node:test");
const prisma = require("../prismaClient");
const router = require("./payments");

const withServer = async (t, app) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
};

const configureTestEnv = (t) => {
  const keys = ["PAYSTACK_SECRET_KEY", "FRONTEND_URL", "NODE_ENV", "PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.PAYSTACK_SECRET_KEY = "test-only-key";
  process.env.FRONTEND_URL = "https://app.example.invalid";
  process.env.NODE_ENV = "production";
  delete process.env.PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
  });
}

const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: "user-test", email: "test@example.invalid", plan: "free", subscriptionStatus: "inactive" };
    next();
  });
  app.use(router);
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ error: error.message }));
  return app;
};

const createUnauthenticatedTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use(router);
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ error: error.message }));
  return app;
};

test("payment initialization and verification reject requests without authentication", async (t) => {
  configureTestEnv(t);
  const base = await withServer(t, createUnauthenticatedTestApp());

  const initialize = await fetch(`${base}/initialize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan: "BASIC" }),
  });
  assert.equal(initialize.status, 401);

  const verify = await fetch(`${base}/verify?reference=untrusted-reference`);
  assert.equal(verify.status, 401);
});

test("catalog contains only Basic/Plus and checkout stays disabled until explicit configuration", async (t) => {
  configureTestEnv(t);
  const originalFetch = global.fetch;
  const providerRequests = [];
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://api.paystack.co/")) return originalFetch(url, options);
    providerRequests.push({ url: String(url), options });
    return { ok: true, json: async () => ({ status: true, data: { authorization_url: "https://checkout.example.invalid", reference: `reference-${providerRequests.length}` } }) };
  };
  t.after(() => { global.fetch = originalFetch; });
  const base = await withServer(t, createTestApp());

  const catalogResponse = await originalFetch(`${base}/plans`);
  const catalog = (await catalogResponse.json()).plans;
  assert.deepEqual(catalog.map((plan) => plan.key), ["BASIC", "PLUS"]);
  assert.ok(catalog.every((plan) => !plan.checkoutAvailable));
  assert.equal(catalog[0].prices.NGN, 700000);
  assert.equal(catalog[0].prices.USD, 700);
  assert.equal(catalog[1].prices.NGN, 2000000);
  assert.equal(catalog[1].prices.USD, 2000);

  const disabledResponse = await originalFetch(`${base}/initialize`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: "BASIC" }),
  });
  assert.equal(disabledResponse.status, 503);
  assert.equal(providerRequests.length, 0);

  process.env.PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT = "true";
  const enabledCatalog = (await (await originalFetch(`${base}/plans`)).json()).plans;
  assert.ok(enabledCatalog.every((plan) => plan.checkoutAvailable));
  for (const [plan, expectedAmount] of [["BASIC", 700000], ["PLUS", 2000000]]) {
    const response = await originalFetch(`${base}/initialize`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, amount: 1, currency: "USD" }),
    });
    assert.equal(response.status, 200);
    const requestBody = JSON.parse(providerRequests.at(-1).options.body);
    assert.equal(requestBody.amount, expectedAmount);
    assert.equal(requestBody.metadata.plan, plan);
  }
  const legacyPlanResponse = await originalFetch(`${base}/initialize`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: "PRO" }),
  });
  assert.equal(legacyPlanResponse.status, 400);
  assert.equal(providerRequests.length, 2);
});

test("verified Paystack payment activates only the selected Basic or Plus plan", async (t) => {
  configureTestEnv(t);
  process.env.PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT = "true";
  const originalFetch = global.fetch;
  const originalTransaction = prisma.$transaction;
  const writes = [];
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ status: true, data: {
      reference: "reference-plus",
      status: "success",
      paid_at: "2026-10-01T12:00:00.000Z",
      amount: 2000000,
      currency: "NGN",
      metadata: { userId: "user-test", plan: "PLUS" },
    } }),
  });
  prisma.$transaction = async (callback) => callback({
    payment: { create: async ({ data }) => { writes.push({ kind: "payment", data }); return data; } },
    user: { update: async ({ data, select }) => {
      writes.push({ kind: "user", data });
      const user = { id: "user-test", email: "test@example.invalid", ...data, createdAt: new Date() };
      return Object.fromEntries(Object.keys(select).map((key) => [key, user[key]]));
    } },
  });
  t.after(() => { global.fetch = originalFetch; prisma.$transaction = originalTransaction; });
  const base = await withServer(t, createTestApp());

  const response = await originalFetch(`${base}/verify?reference=reference-plus`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.plan, "PLUS");
  assert.equal(body.user.plan, "PLUS");
  assert.equal(writes.find((write) => write.kind === "payment").data.plan, "PLUS");
  assert.equal(writes.find((write) => write.kind === "payment").data.amount, 2000000);
  assert.equal(writes.find((write) => write.kind === "user").data.plan, "PLUS");
  assert.equal(writes.find((write) => write.kind === "user").data.subscriptionStatus, "active");
});
