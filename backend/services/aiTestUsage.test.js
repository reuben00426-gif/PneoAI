const test = require("node:test");
const assert = require("node:assert/strict");
const { AI_TEST_KIND, reserveAiTestAttempt, utcMonthStart } = require("./aiTestUsage");

test("AI test period starts at the UTC calendar month", () => {
  assert.equal(utcMonthStart(new Date("2026-10-20T23:00:00Z")).toISOString(), "2026-10-01T00:00:00.000Z");
});

test("reserves one provider attempt without recording the customer question", async () => {
  const calls = [];
  const prisma = {
    $transaction: (callback, options) => {
      assert.equal(options.isolationLevel, "Serializable");
      return callback({
        aiUsageEvent: {
          count: async ({ where }) => { calls.push(["count", where]); return 4; },
          create: async ({ data }) => { calls.push(["create", data]); return { id: "usage" }; },
        },
      });
    },
  };
  const result = await reserveAiTestAttempt(prisma, {
    userId: "tenant-a", limit: 10, now: new Date("2026-10-20T00:00:00Z"),
  });
  assert.equal(result.used, 5);
  assert.equal(calls[0][1].kind, AI_TEST_KIND);
  assert.deepEqual(calls[1][1], { userId: "tenant-a", kind: AI_TEST_KIND, provider: "openai" });
});

test("rejects once the monthly provider-attempt cap is reached", async () => {
  const prisma = { $transaction: (callback) => callback({ aiUsageEvent: { count: async () => 2, create: async () => assert.fail("must not reserve") } }) };
  await assert.rejects(
    reserveAiTestAttempt(prisma, { userId: "tenant-a", limit: 2 }),
    (error) => error.statusCode === 429,
  );
});
