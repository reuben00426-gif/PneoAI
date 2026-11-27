const crypto = require("crypto");
const { getEffectivePlan, getPlanConfig } = require("./subscription");

const verifyWebhookSecret = (expected, provided) => {
  if (typeof expected !== "string" || !expected || typeof provided !== "string") {
    return false;
  }
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return expectedBytes.length === providedBytes.length &&
    crypto.timingSafeEqual(expectedBytes, providedBytes);
};

const canTriggerAutomation = (user, automation) => {
  if (!getEffectivePlan(user)) return false;
  const trigger = String(automation?.triggerType || "").toLowerCase();
  if (["whatsapp", "whatsapp_message"].includes(trigger)) {
    return getPlanConfig(user).whatsappEnabled === true;
  }
  return true;
};

const normalizeWebhookEventId = (value) => {
  if (typeof value !== "string" || !value.trim() || value.length > 200) return null;
  return crypto.createHash("sha256").update(value.trim()).digest("hex");
};

module.exports = { verifyWebhookSecret, canTriggerAutomation, normalizeWebhookEventId };
