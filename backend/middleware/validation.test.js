const assert = require("node:assert/strict");
const test = require("node:test");
const { validateAutomationBody } = require("./validation");

const validate = (body) => new Promise((resolve) => {
  const req = { body };
  validateAutomationBody(req, {}, (error) => resolve({ error, body: req.validatedBody }));
});

test("manual and generic webhook automations accept only supported internal log actions", async () => {
  for (const triggerType of ["manual", "webhook"]) {
    for (const action of ["log:recorded", "save_log:recorded"]) {
      const result = await validate({ name: "Test", trigger: "event", triggerType, action });
      assert.equal(result.error, undefined);
    }
    for (const action of ["message:Welcome", "reply:Welcome", "email:Welcome"]) {
      const result = await validate({ name: "Test", trigger: "event", triggerType, action });
      assert.equal(result.error?.statusCode, 400);
    }
  }
});

test("WhatsApp automations accept message actions and reject empty or unknown actions", async () => {
  const valid = await validate({ name: "Test", trigger: "hello", triggerType: "whatsapp_message", action: "reply:Hello" });
  assert.equal(valid.error, undefined);
  for (const action of ["reply:", "unknown:payload"]) {
    const result = await validate({ name: "Test", trigger: "hello", triggerType: "whatsapp_message", action });
    assert.equal(result.error?.statusCode, 400);
  }
});
