const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getEffectivePlan,
  getPlanConfig,
  getPublicPlanCatalog,
  hasEntitlement,
  isSubscriptionActive,
  normalizePlan,
  PAID_PLANS,
} = require("./subscription");

const activeUser = (plan) => ({
  plan,
  subscriptionStatus: "active",
  expiresAt: new Date(Date.now() + 86400000),
});

test("only Basic and Plus are recognized paid plan identifiers", () => {
  assert.deepEqual(PAID_PLANS, ["BASIC", "PLUS"]);
  assert.equal(normalizePlan("basic"), "BASIC");
  assert.equal(normalizePlan("PLUS"), "PLUS");
  for (const retired of ["free", "pro", "enterprise", "unknown"]) {
    assert.equal(normalizePlan(retired), null);
    assert.equal(getEffectivePlan(activeUser(retired)), null);
    assert.equal(getPlanConfig(activeUser(retired)).entitlements.length, 0);
  }
});

test("Basic receives the declared core entitlements and retained provisional quotas", () => {
  const basic = getPlanConfig("BASIC");
  for (const feature of [
    "training", "text_import", "document_import", "website_import", "business_manager",
    "customers", "leads", "pipeline", "follow_ups", "orders_sales", "whatsapp",
    "approved_knowledge_answers", "basic_automations", "routine_workflows", "basic_reports",
    "usage_dashboard",
  ]) assert.ok(basic.entitlements.includes(feature), feature);
  assert.deepEqual(basic.prices, { NGN: 700000, USD: 700 });
  assert.deepEqual(basic.limits, { knowledgeItems: 100, customers: 1000, monthlyAiTests: 100 });
  assert.equal(basic.automationLimit, 10);
  assert.equal(basic.limitsStatus, "provisional");
});

test("Plus inherits all Basic entitlements and adds the declared Plus capabilities", () => {
  const basic = getPlanConfig("BASIC");
  const plus = getPlanConfig("PLUS");
  for (const feature of basic.entitlements) assert.ok(plus.entitlements.includes(feature), feature);
  for (const feature of [
    "voice_training", "richer_knowledge", "advanced_automations", "advanced_lead_handling",
    "escalation_controls", "deeper_reporting", "expanded_testing", "advanced_controls",
  ]) assert.ok(plus.entitlements.includes(feature), feature);
  assert.deepEqual(plus.prices, { NGN: 2000000, USD: 2000 });
  assert.deepEqual(plus.limits, { knowledgeItems: 500, customers: 5000, monthlyAiTests: 500 });
  assert.equal(plus.automationLimit, 50);
  assert.equal(plus.limitsStatus, "provisional");
});

test("retained provisional usage caps are higher for Plus and gate entitlements by subscription state", () => {
  const basic = activeUser("BASIC");
  const plus = activeUser("PLUS");
  assert.ok(getPlanConfig(plus).automationLimit > getPlanConfig(basic).automationLimit);
  assert.ok(getPlanConfig(plus).limits.knowledgeItems > getPlanConfig(basic).limits.knowledgeItems);
  assert.ok(getPlanConfig(plus).limits.customers > getPlanConfig(basic).limits.customers);
  assert.ok(getPlanConfig(plus).limits.monthlyAiTests > getPlanConfig(basic).limits.monthlyAiTests);
  assert.equal(hasEntitlement(basic, "voice_training"), false);
  assert.equal(hasEntitlement(plus, "voice_training"), true);
  assert.equal(hasEntitlement({ ...plus, subscriptionStatus: "inactive" }, "voice_training"), false);
});

test("missing, expired and invalid subscription states grant no plan access", () => {
  for (const state of [
    { plan: "PLUS", subscriptionStatus: "active", expiresAt: null },
    { plan: "PLUS", subscriptionStatus: "pending", expiresAt: new Date(Date.now() + 86400000) },
    { plan: "PLUS", subscriptionStatus: "active", expiresAt: "not-a-date" },
    { plan: "BASIC", subscriptionStatus: "active", expiresAt: new Date(Date.now() - 1000) },
  ]) {
    assert.equal(isSubscriptionActive(state), false);
    assert.equal(getEffectivePlan(state), null);
    assert.equal(hasEntitlement(state, "training"), false);
  }
});

test("public catalogue exposes Basic and Plus only and checkout is opt-in", () => {
  const disabled = getPublicPlanCatalog({ paystackConfigured: true });
  assert.deepEqual(disabled.map((plan) => plan.key), ["BASIC", "PLUS"]);
  assert.ok(disabled.every((plan) => plan.checkoutAvailable === false));
  assert.ok(disabled.every((plan) => plan.checkoutCurrencies.length === 0));
  assert.deepEqual(disabled[1].entitlements, disabled[0].entitlements.concat([
    "voice_training", "richer_knowledge", "advanced_automations", "advanced_lead_handling",
    "escalation_controls", "deeper_reporting", "expanded_testing", "advanced_controls",
  ]));
});
