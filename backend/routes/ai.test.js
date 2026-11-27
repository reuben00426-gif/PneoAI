const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const test = require("node:test");
const prisma = require("../prismaClient");
const router = require("./ai");

test("AI save preserves the reviewed trigger type and rejects unsupported channel types", async (t) => {
  const originalCount = prisma.automation.count;
  const originalCreate = prisma.automation.create;
  const created = [];
  prisma.automation.count = async () => 0;
  prisma.automation.create = async ({ data }) => {
    created.push(data);
    return { id: "automation-test", ...data };
  };

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: "user-test", email: "test@example.invalid", plan: "BASIC", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) };
    next();
  });
  app.use(router);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    prisma.automation.count = originalCount;
    prisma.automation.create = originalCreate;
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  const oldOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  const preview = await fetch(`${base}/generate-automation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "When a customer says hello" }),
  });
  if (oldOpenAiKey !== undefined) process.env.OPENAI_API_KEY = oldOpenAiKey;
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).mode, "mock");

  const missingBody = await fetch(`${base}/generate-automation`, { method: "POST" });
  assert.equal(missingBody.status, 400);

  const valid = await fetch(`${base}/save-automation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ automation: {
      name: "Review event",
      trigger: "event received",
      triggerType: "webhook",
      action: "log:record event",
    } }),
  });
  assert.equal(valid.status, 200);
  assert.equal(created[0].triggerType, "webhook");

  const invalid = await fetch(`${base}/save-automation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ automation: {
      name: "Unsupported channel",
      trigger: "new email",
      triggerType: "email",
      action: "reply:Thanks",
    } }),
  });
  assert.equal(invalid.status, 400);
  assert.equal(created.length, 1);
});
