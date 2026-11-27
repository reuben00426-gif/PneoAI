const express = require("express");
const { webhookLimiter } = require("../middleware/rateLimiter");
const prisma = require("../prismaClient");
const asyncHandler = require("../middleware/asyncHandler");
const { validateAutomationId } = require("../middleware/validation");
const { addAutomationExecutionJob } = require("../queue/service");
const { canTriggerAutomation, normalizeWebhookEventId, verifyWebhookSecret } = require("../services/webhookSecurity");

const router = express.Router();

router.post(
  "/:automationId",
  webhookLimiter,
  validateAutomationId,
  asyncHandler(async (req, res) => {
    const automation = await prisma.automation.findUnique({
      where: { id: req.params.automationId },
    });

    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    if (!verifyWebhookSecret(automation.webhookSecret, req.header("x-webhook-secret"))) {
      return res.status(401).json({ error: "Invalid webhook secret" });
    }

    const user = automation.userId
      ? await prisma.user.findUnique({
          where: { id: automation.userId },
          select: { id: true, plan: true, subscriptionStatus: true, expiresAt: true, createdAt: true },
        })
      : null;
    if (!user) return res.status(404).json({ error: "Automation not found" });
    if (!canTriggerAutomation(user, automation)) {
      return res.status(403).json({ error: "An active subscription with WhatsApp access is required." });
    }

    const eventId = req.header("x-webhook-id") || req.body?.event_id || req.body?.eventId;
    const webhookEventId = normalizeWebhookEventId(eventId);

    try {
      const executionJob = await addAutomationExecutionJob(
        automation.id,
        automation.userId,
        {
          source: "webhook",
          payload: req.body ?? {},
          webhookEventId,
        },
      );

      return res.status(202).json({
        success: true,
        message: executionJob.duplicate ? "Duplicate webhook event already accepted" : "Webhook automation queued for execution",
        executionJobId: executionJob.id,
        bullJobId: executionJob.bullJobId,
        duplicate: executionJob.duplicate === true,
        queued: executionJob.queued !== false,
      });
    } catch (error) {
      console.error("Error queuing webhook automation:", { code: error.code || error.name || "queue_error" });
      return res.status(503).json({
        success: false,
        message: "Failed to queue webhook automation",
      });
    }
  }),
);

module.exports = router;
