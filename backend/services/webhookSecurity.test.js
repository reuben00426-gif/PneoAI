const test = require("node:test");
const assert = require("node:assert/strict");
const {
  verifyWebhookSecret,
  canTriggerAutomation,
  normalizeWebhookEventId,
} = require("./webhookSecurity");

test("webhook secrets must be configured and match", () => {
  assert.equal(verifyWebhookSecret(null, "anything"), false);
  assert.equal(verifyWebhookSecret("configured", undefined), false);
  assert.equal(verifyWebhookSecret("configured-secret", "wrong-secret"), false);
  assert.equal(verifyWebhookSecret("configured-secret", "configured-secret"), true);
});

test("expired WhatsApp subscriptions cannot trigger through generic webhooks", () => {
  const expiredBasic = {
    plan: "basic",
    subscriptionStatus: "active",
    expiresAt: new Date(Date.now() - 1000),
  };
  assert.equal(canTriggerAutomation(expiredBasic, { triggerType: "whatsapp_message" }), false);
  assert.equal(canTriggerAutomation({ plan: "free" }, { triggerType: "webhook" }), false);
  assert.equal(canTriggerAutomation({ plan: "basic", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) }, { triggerType: "whatsapp_message" }), true);
  assert.equal(canTriggerAutomation({ plan: "pro", subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) }, { triggerType: "webhook" }), false);
});

test("webhook event IDs normalize to a bounded stable digest", () => {
  const digest = normalizeWebhookEventId("provider-event-1");
  assert.equal(digest, normalizeWebhookEventId("provider-event-1"));
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(normalizeWebhookEventId(" "), null);
  assert.equal(normalizeWebhookEventId("x".repeat(201)), null);
});
