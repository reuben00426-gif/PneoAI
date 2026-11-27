const assert = require("node:assert/strict");
const test = require("node:test");
const prisma = require("../prismaClient");
const { requireActivePaidSubscription, enforceAutomationCreationLimit } = require("./subscription");

const checkSubscription = (user) => new Promise((resolve) => {
  requireActivePaidSubscription("AI Builder")({ user }, {}, (error) => resolve(error || null));
});

test("active Basic and Plus plans are treated as paid subscriptions", async () => {
  for (const plan of ["BASIC", "PLUS"]) {
    assert.equal(await checkSubscription({ plan, subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) }), null);
  }
});

test("free, expired and unknown plans cannot pass paid-subscription middleware", async () => {
  const expiredAt = new Date(Date.now() - 60_000);
  for (const user of [
    { plan: "free", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) },
    { plan: "PLUS", subscriptionStatus: "active", expiresAt: expiredAt },
    { plan: "PLUS", subscriptionStatus: "active", expiresAt: null },
    { plan: "PRO", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) },
    { plan: "unrecognized-plan", subscriptionStatus: "active" },
  ]) {
    const error = await checkSubscription(user);
    assert.equal(error?.statusCode, 403);
    assert.match(error.message, /active Basic or Plus subscription/);
  }
});

test("Basic and Plus automation quotas reject over-limit creation at the backend boundary", async (t) => {
  const originalCount = prisma.automation.count;
  t.after(() => { prisma.automation.count = originalCount; });
  const checkCreate = async (plan, count) => {
    prisma.automation.count = async ({ where }) => {
      assert.equal(where.userId, "tenant-test");
      return count;
    };
    return new Promise((resolve) => enforceAutomationCreationLimit({
      user: { plan, subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000), id: "tenant-test" },
      validatedBody: { triggerType: "manual" },
    }, {}, (error) => resolve(error || null)));
  };

  assert.equal((await checkCreate("BASIC", 9)), null);
  assert.match((await checkCreate("BASIC", 10)).message, /limited to 10 automations/);
  assert.equal((await checkCreate("PLUS", 49)), null);
  assert.match((await checkCreate("PLUS", 50)).message, /limited to 50 automations/);
});

test("request-supplied plan data cannot bypass subscription enforcement", async () => {
  const error = await new Promise((resolve) => enforceAutomationCreationLimit({
    user: { plan: "PRO", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000), id: "tenant-test" },
    body: { plan: "PLUS" },
    validatedBody: { triggerType: "manual" },
  }, {}, (nextError) => resolve(nextError || null)));
  assert.equal(error?.statusCode, 403);
  assert.match(error.message, /active Basic or Plus/);
});
