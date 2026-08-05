const express = require("express");
const prisma = require("../prismaClient");
const asyncHandler = require("../middleware/asyncHandler");
const { validateAutomationId } = require("../middleware/validation");
const { addAutomationExecutionJob } = require("../queue/service");

const router = express.Router();

router.post(
  "/:automationId",
  validateAutomationId,
  asyncHandler(async (req, res) => {
    const automation = await prisma.automation.findUnique({
      where: { id: req.params.automationId },
    });

    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    if (automation.webhookSecret) {
      const providedSecret = req.header("x-webhook-secret");
      if (!providedSecret || providedSecret !== automation.webhookSecret) {
        return res.status(401).json({ error: "Invalid webhook secret" });
      }
    }

    try {
      // Queue the automation execution (webhook doesn't have userId, use a system user concept)
      const executionJob = await addAutomationExecutionJob(
        automation.id,
        automation.userId,
        {
          source: "webhook",
          payload: req.body ?? {},
        },
      );

      return res.status(202).json({
        success: true,
        message: "Webhook automation queued for execution",
        executionJobId: executionJob.id,
        bullJobId: executionJob.bullJobId,
      });
    } catch (error) {
      console.error("Error queuing webhook automation:", error.message);
      return res.status(500).json({
        success: false,
        message: "Failed to queue webhook automation",
        error: error.message,
      });
    }
  }),
);

module.exports = router;
