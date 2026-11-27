const express = require("express");
const authMiddleware = require("../middleware/auth");
const prisma = require("../prismaClient");
const asyncHandler = require("../middleware/asyncHandler");
const {
  validateAutomationBody,
  validateAutomationId,
  validateWebhookSecretBody,
} = require("../middleware/validation");
const {
  enforceAutomationCreationLimit,
  enforceAutomationRunAccess,
} = require("../middleware/subscription");
const { automationExecuteLimiter } = require("../middleware/rateLimiter");
const { addAutomationExecutionJob } = require("../queue/service");

const router = express.Router();

// POST /automations - Create a new automation
router.post(
  "/",
  authMiddleware,
  validateAutomationBody,
  enforceAutomationCreationLimit,
  asyncHandler(async (req, res) => {
    const { name, trigger, action, triggerType } = req.validatedBody;
    const automation = await prisma.automation.create({
      data: {
        userId: req.user.id,
        name,
        trigger,
        triggerType,
        action,
      },
    });

    res.status(201).json(automation);
  }),
);

// GET /automations - Get all automations for authenticated user
router.get(
  "/",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const automations = await prisma.automation.findMany({
      where: {
        userId: req.user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json(automations);
  }),
);

// GET /automations/:id - Get single automation by ID (only if owned by user)
router.get(
  "/:id",
  authMiddleware,
  validateAutomationId,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const automation = await prisma.automation.findFirst({
      where: { id, userId: req.user.id },
    });

    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    res.json(automation);
  }),
);

router.patch(
  "/:id/webhook-secret",
  authMiddleware,
  validateAutomationId,
  validateWebhookSecretBody,
  asyncHandler(async (req, res) => {
    const automation = await prisma.automation.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });

    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    const updatedAutomation = await prisma.automation.update({
      where: { id: automation.id },
      data: { webhookSecret: req.validatedBody.webhookSecret },
    });

    res.json(updatedAutomation);
  }),
);

// POST /automations/:id/run - Execute automation via queue
router.post(
  "/:id/run",
  authMiddleware,
  automationExecuteLimiter,
  validateAutomationId,
  asyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const automation = await prisma.automation.findFirst({
      where: { id, userId: req.user.id },
    });
    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    req.automation = automation;
    return next();
  }),
  enforceAutomationRunAccess,
  asyncHandler(async (req, res) => {
    const automation = req.automation;
    const userId = req.user.id;

    try {
      // Add job to BullMQ queue.
      const executionJob = await addAutomationExecutionJob(
        automation.id,
        userId,
        {
          source: "manual",
          payload: req.body || {},
        },
      );

      return res.status(202).json({
        success: true,
        message: "Automation queued for execution",
        executionJobId: executionJob.id,
        bullJobId: executionJob.bullJobId,
        status: executionJob.status,
        queued: true,
      });
    } catch (error) {
      console.error("Error queuing automation:", { errorCode: error.code || error.name || "queue_error" });
      return res.status(500).json({
        success: false,
        message: "Failed to queue automation execution",
        error: "Failed to queue automation execution",
      });
    }
  }),
);

// GET /automations/:id/logs - fetch logs for an automation (owned by user)
router.get(
  "/:id/logs",
  authMiddleware,
  validateAutomationId,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const automation = await prisma.automation.findFirst({
      where: { id, userId: req.user.id },
    });
    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    const logs = await prisma.log.findMany({
      where: { automationId: id },
      orderBy: { createdAt: "desc" },
    });

    res.json(logs);
  }),
);

// GET /automations/:id/executions - Get execution jobs for an automation
router.get(
  "/:id/executions",
  authMiddleware,
  validateAutomationId,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    const automation = await prisma.automation.findFirst({
      where: { id, userId: req.user.id },
    });
    if (!automation) {
      return res.status(404).json({ error: "Automation not found" });
    }

    const executions = await prisma.executionJob.findMany({
      where: { automationId: id },
      orderBy: { createdAt: "desc" },
      take: parseInt(limit, 10),
      skip: parseInt(offset, 10),
      select: {
        id: true,
        bullJobId: true,
        status: true,
        retryCount: true,
        error: true,
        source: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
      },
    });

    res.json(executions);
  }),
);

module.exports = router;
