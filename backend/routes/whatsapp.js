const express = require("express");
const prisma = require("../prismaClient");
const asyncHandler = require("../middleware/asyncHandler");
const { addAutomationExecutionJob } = require("../queue/service");
const {
  extractIncomingMessages,
  getWhatsAppConfig,
  verifySignature,
} = require("../services/whatsapp");
const { redis } = require("../queue/config");
const { getPlanConfig } = require("../services/subscription");
const { whatsappLimiter } = require("../middleware/rateLimiter");

const router = express.Router();
const whatsappTriggerTypes = ["whatsapp_message", "whatsapp"];

const normalizeMatchText = (value) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const getTriggerKeywords = (trigger) => {
  const normalized = normalizeMatchText(trigger).replace(/^keyword\s*:/, "");

  return normalized
    .split(/[,;\n|]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
};

const automationMatchesMessage = (automation, message) => {
  const text = normalizeMatchText(message.text);
  if (!text) return false;

  const keywords = getTriggerKeywords(automation.trigger);
  if (!keywords.length) return false;

  return keywords.some((keyword) => text.includes(keyword));
};

router.use((req, res, next) => {
  next();
});

router.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"] || req.query["hub.verify-token"];
  const challenge = req.query["hub.challenge"];
  const { verifyToken } = getWhatsAppConfig();

  if (mode === "subscribe" && token === verifyToken) {
    return res.status(200).send(challenge);
  }

  return res.status(403).send("Forbidden");
});

router.post(
  "/webhook",
  whatsappLimiter,
  asyncHandler(async (req, res) => {
    if (!req.body) {
      return res.sendStatus(200);
    }

    if (!verifySignature(req)) {
      return res.sendStatus(401);
    }

    const incomingMessages = extractIncomingMessages(req.body);
    if (!incomingMessages.length) {
      return res.json({ ok: true, processed: 0, queued: 0 });
    }

    let automations = [];

    try {
      automations = await prisma.automation.findMany({
        where: {
          OR: whatsappTriggerTypes.map((triggerType) => ({
            triggerType: { equals: triggerType, mode: "insensitive" },
          })),
        },
        select: {
          id: true,
          userId: true,
          name: true,
          trigger: true,
          triggerType: true,
          action: true,
          user: {
            select: {
              plan: true,
              subscriptionStatus: true,
              expiresAt: true,
            },
          },
        },
      });
    } catch (error) {
      console.error("WhatsApp automation lookup failed");
      return res.status(503).json({ error: "Webhook processing temporarily unavailable" });
    }

    let queued = 0;
    let skipped = 0;
    let failed = 0;
    let duplicates = 0;

    for (const message of incomingMessages) {
      // Deduplicate by WhatsApp message id to avoid double processing
      const messageId = message.messageId;
      if (messageId) {
        const dedupKey = `whatsapp:processed:${messageId}`;
        try {
          const set = await redis.set(dedupKey, "1", "NX", "EX", 24 * 60 * 60);
          if (!set) {
            duplicates++;
            console.log("duplicate_event_ignored");
            skipped++;
            continue;
          }
        } catch (err) {
          console.error("WhatsApp deduplication unavailable; requesting provider retry");
          return res.status(503).json({ error: "Webhook processing temporarily unavailable" });
        }
      }
      const matches = automations.filter(
        (automation) =>
          automation.userId &&
          automationMatchesMessage(automation, message) &&
          getPlanConfig(automation.user).whatsappEnabled,
      );

      if (!matches.length) {
        skipped++;
        continue;
      }

      let messageQueueFailed = false;
      for (const automation of matches) {
        try {
          const queuedJob = await addAutomationExecutionJob(automation.id, automation.userId, {
            source: "whatsapp",
            payload: {
              whatsapp: message,
              webhookReceivedAt: new Date().toISOString(),
            },
          });
          if (queuedJob.duplicate) skipped++;
          else queued++;
        } catch (error) {
          failed++;
          messageQueueFailed = true;
          console.error("WhatsApp automation queue failed:", { automationId: automation.id });
        }
      }
      if (messageQueueFailed) {
        if (messageId) await redis.del(`whatsapp:processed:${messageId}`).catch(() => {});
        return res.status(503).json({ error: "Webhook processing temporarily unavailable" });
      }
    }

    return res.status(202).json({
      success: true,
      processed: incomingMessages.length,
      queued,
      skipped,
      failed,
    });
  }),
);

module.exports = router;
