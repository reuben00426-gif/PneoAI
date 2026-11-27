const assert = require("node:assert/strict");
const test = require("node:test");
const prisma = require("../prismaClient");
const { executeAutomation } = require("./executionEngine");

test("manual and generic-webhook message actions fail instead of logging simulated delivery as success", async (t) => {
  const originalCreate = prisma.log.create;
  const logs = [];
  prisma.log.create = async ({ data }) => {
    logs.push(data);
    return { id: `log-${logs.length}`, ...data };
  };
  t.after(() => { prisma.log.create = originalCreate; });

  for (const source of ["manual", "webhook"]) {
    const result = await executeAutomation(
      { id: "automation-1", name: "No delivery adapter", action: "reply:Hello" },
      { source },
    );
    assert.equal(result.success, false);
    assert.equal(result.status, "failed");
    assert.equal(result.replyText, null);
    assert.match(result.message, /delivery is not configured/);
  }
  assert.deepEqual(logs.map((log) => log.status), ["failed", "failed"]);
});

test("configured log actions remain successful", async (t) => {
  const originalCreate = prisma.log.create;
  prisma.log.create = async ({ data }) => ({ id: "log-ok", ...data });
  t.after(() => { prisma.log.create = originalCreate; });

  const result = await executeAutomation(
    { id: "automation-2", name: "Audit", action: "log:record event" },
  );
  assert.equal(result.success, true);
  assert.equal(result.status, "success");
  assert.equal(result.message, "Logged: record event");
});
