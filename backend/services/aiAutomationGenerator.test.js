const assert = require("node:assert/strict");
const test = require("node:test");
const { generateAutomationDraft, validateAutomationDraft } = require("./aiAutomationGenerator");

const withEnvironment = async (updates, callback) => {
  const previous = Object.fromEntries(Object.keys(updates).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) delete process.env[key];
    else process.env[key] = value;
  }
  try { return await callback(); }
  finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test("missing provider credential returns an explicitly marked template preview", async () => {
  await withEnvironment({ OPENAI_API_KEY: null }, async () => {
    const result = await generateAutomationDraft("When a customer says hello");
    assert.equal(result.mode, "mock");
    assert.equal(result.automation.trigger, "hello");
  });
});

test("configured provider returns a live-marked validated draft", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ output_text: JSON.stringify({
      name: "Webhook audit",
      trigger: "provider event",
      triggerType: "webhook",
      action: "log:record event",
    }) }),
  });
  try {
    await withEnvironment({ OPENAI_API_KEY: "test-only-key" }, async () => {
      const result = await generateAutomationDraft("Record provider events");
      assert.equal(result.mode, "live");
      assert.equal(result.automation.triggerType, "webhook");
    });
  } finally { global.fetch = originalFetch; }
});

test("provider failures reject instead of returning a mock success", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  try {
    await withEnvironment({ OPENAI_API_KEY: "test-only-key" }, async () => {
      await assert.rejects(generateAutomationDraft("Create a workflow"), { statusCode: 502 });
    });
  } finally { global.fetch = originalFetch; }
});

test("draft validation rejects unsupported trigger and action types instead of silently changing them", () => {
  assert.throws(() => validateAutomationDraft({
    name: "Unsupported channel",
    trigger: "new email",
    triggerType: "email",
    action: "reply:Thanks",
  }), { statusCode: 400 });
  assert.throws(() => validateAutomationDraft({
    name: "Unsupported action",
    trigger: "new event",
    triggerType: "webhook",
    action: "send_email:Thanks",
  }), { statusCode: 400 });
  assert.throws(() => validateAutomationDraft({
    name: "Unspecified action",
    trigger: "new event",
    triggerType: "webhook",
    action: "send a message",
  }), { statusCode: 400 });
});
