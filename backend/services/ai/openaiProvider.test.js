const assert = require("node:assert/strict");
const test = require("node:test");
const { createAutomationFromPrompt } = require("./aiProvider");

test("legacy automation provider delegates to the configured OpenAI generation path", async (t) => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.OPENAI_MODEL;
  const originalFetch = global.fetch;
  process.env.OPENAI_API_KEY = "test-only-key";
  process.env.OPENAI_MODEL = "gpt-test-model";
  let called = false;
  global.fetch = async (url, options) => {
    called = true;
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(JSON.parse(options.body).model, "gpt-test-model");
    return {
      ok: true,
      json: async () => ({ output_text: JSON.stringify({
        name: "Provider generated",
        trigger: "new order",
        triggerType: "webhook",
        action: "reply:New order received",
      }) }),
    };
  };
  t.after(() => {
    global.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = previousModel;
  });

  const result = await createAutomationFromPrompt("Record a new order");
  assert.equal(called, true);
  assert.equal(result.mode, "live");
  assert.equal(result.automation.name, "Provider generated");
});

test("legacy automation provider keeps template mode explicit when OpenAI is not configured", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const result = await createAutomationFromPrompt("When a customer says hello");
    assert.equal(result.mode, "mock");
    assert.equal(result.automation.trigger, "hello");
  } finally {
    if (previousKey !== undefined) process.env.OPENAI_API_KEY = previousKey;
  }
});
