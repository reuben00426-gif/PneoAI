import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./pricingCatalog.mjs", import.meta.url), "utf8");
const pageSource = await readFile(new URL("../pages/pricing.js", import.meta.url), "utf8");
const authSource = await readFile(new URL("./useAuth.js", import.meta.url), "utf8");
const apiSource = await readFile(new URL("./api.js", import.meta.url), "utf8");
const { FALLBACK_PLAN_CATALOG, formatPlanPrice, isCheckoutActionAvailable, mergePublicCatalog } =
  await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const { readApiResponse } = await import(`data:text/javascript;base64,${Buffer.from(apiSource).toString("base64")}`);

test("public catalogue contains only Basic and Plus with approved prices", () => {
  assert.deepEqual(FALLBACK_PLAN_CATALOG.map(({ key }) => key), ["BASIC", "PLUS"]);
  assert.equal(formatPlanPrice(FALLBACK_PLAN_CATALOG[0].prices), "₦7,000/month or $7/month");
  assert.equal(formatPlanPrice(FALLBACK_PLAN_CATALOG[1].prices), "₦20,000/month or $20/month");
  assert.ok(FALLBACK_PLAN_CATALOG.every((plan) => plan.checkoutAvailable === false));
  assert.ok(FALLBACK_PLAN_CATALOG.every((plan) => plan.limitsStatus === "provisional"));
});

test("catalogue failures and unexpected legacy plans retain the safe public fallback", () => {
  assert.deepEqual(mergePublicCatalog(null).map(({ key }) => key), ["BASIC", "PLUS"]);
  assert.deepEqual(mergePublicCatalog([{ key: "PRO", name: "Pro" }]).map(({ key }) => key), ["BASIC", "PLUS"]);
  assert.equal(mergePublicCatalog([{ key: "BASIC", prices: { NGN: 700000 } }])[0].prices.USD, 700);
});

test("checkout action remains disabled until a signed-in account and server approval exist", () => {
  const enabledPlan = { checkoutAvailable: true };
  assert.equal(isCheckoutActionAvailable(enabledPlan, null), false);
  assert.equal(isCheckoutActionAvailable({ checkoutAvailable: false }, { id: "user" }), false);
  assert.equal(isCheckoutActionAvailable(enabledPlan, { id: "user" }), true);
});

test("API errors retain HTTP status so auth only clears explicitly rejected sessions", async () => {
  await assert.rejects(
    readApiResponse({ ok: false, status: 503, json: async () => ({}) }, "Failed."),
    (error) => error.status === 503,
  );
  await assert.rejects(
    readApiResponse({ ok: false, status: 401, json: async () => ({}) }, "Failed."),
    (error) => error.status === 401,
  );
});

test("pricing page renders publicly and reserves account/payment calls for token-bearing sessions", () => {
  assert.match(pageSource, /<Layout[^>]*publicPage/);
  assert.doesNotMatch(pageSource, /router\.replace\(["']\/login/);
  assert.match(pageSource, /useAuth\(\)/);
  assert.match(pageSource, /if \(!token \|\| !reference\) return;/);
  assert.match(pageSource, /Authorization: `Bearer \$\{token\}`/);
  assert.match(authSource, /if \(error\.status === 401\) logout\(\)/);
  assert.match(pageSource, /Want to manage a subscription\?[\s\S]*href="\/login"[\s\S]*href="\/register"/);
});
