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
  console.log("WHATSAPP ROUTER HIT:", req.method, req.originalUrl);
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
      console.error("WhatsApp automation lookup failed:", error.message);
      return res.status(200).json({
        ok: true,
        processed: incomingMessages.length,
        queued: 0,
        error: "Automation lookup failed but webhook acknowledged",
      });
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
            console.log("duplicate_event_ignored", {
              messageId,
              sender: message.sender,
            });
            skipped++;
            continue;
          }
        } catch (err) {
          console.error(
            "Redis dedupe error for WhatsApp message:",
            err && err.message ? err.message : err,
          );
          // If Redis fails, fall back to processing the message to avoid dropping events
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

      for (const automation of matches) {
        try {
          await addAutomationExecutionJob(automation.id, automation.userId, {
            source: "whatsapp",
            payload: {
              whatsapp: message,
              webhookReceivedAt: new Date().toISOString(),
            },
          });
          queued++;
        } catch (error) {
          failed++;
          console.error("WhatsApp automation queue failed:", {
            automationId: automation.id,
            sender: message.sender,
            error: error.message,
          });
        }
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
