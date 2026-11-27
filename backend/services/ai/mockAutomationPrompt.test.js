const assert = require("node:assert/strict");
const test = require("node:test");
const { createAutomationFromPrompt } = require("./aiProvider");

test("generates the named business-hours automation with the exact reply", async () => {
  const { automation } = await createAutomationFromPrompt(
    "Create an automation named Business Hours Inquiry. Trigger: business hours. Action: reply with the exact message 'Thank you for contacting us! Please contact our team for our current business hours.'",
  );

  assert.deepEqual(automation, {
    name: "Business Hours Inquiry",
    trigger: "business hours",
    action:
      "reply:Thank you for contacting us! Please contact our team for our current business hours.",
  });
});

test("retains the existing hello welcome automation behavior", async () => {
  const { automation } = await createAutomationFromPrompt(
    "When someone says hello, reply with the exact message 'Welcome! We're happy to help.'",
  );

  assert.deepEqual(automation, {
    name: "Greeting Automation",
    trigger: "hello",
    action: "reply:Welcome! We're happy to help.",
  });
});

test("recognizes opening-hours triggers", async () => {
  const { automation } = await createAutomationFromPrompt(
    "Create an automation named Store Opening. Trigger: opening hours. Action: reply with the exact message 'We open at 9:00 a.m.!'",
  );

  assert.deepEqual(automation, {
    name: "Store Opening",
    trigger: "opening hours",
    action: "reply:We open at 9:00 a.m.!",
  });
});

test("generates the price inquiry automation with the requested reply", async () => {
  const { automation } = await createAutomationFromPrompt(
    "Create an automation named Price Inquiry. Trigger: price. Action: reply with the exact message 'Our prices start at $25.00!'",
  );

  assert.deepEqual(automation, {
    name: "Price Inquiry",
    trigger: "price",
    action: "reply:Our prices start at $25.00!",
  });
});

test("keeps the existing fallback for unsupported prompts", async () => {
  const { automation } = await createAutomationFromPrompt(
    "Create an automation for a request the mock does not recognize.",
  );

  assert.deepEqual(automation, {
    name: "General Automation",
    trigger: "hello",
    action: "reply:Thank you for contacting us.",
  });
});
