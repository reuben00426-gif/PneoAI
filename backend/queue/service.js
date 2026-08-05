/**
 * Queue Service
 * Unified interface for adding jobs to BullMQ queues.
 */
const { Queue } = require("bullmq");
const {
  redis,
  queueConfig,
  QUEUE_NAMES,
  waitForRedisReady,
} = require("./config");
const prisma = require("../prismaClient");

const queues = {
  automation: null,
  whatsapp: null,
  ai: null,
};

let queueReady = false;
let queueInitPromise = null;

const allQueuesInitialized = () =>
  Boolean(queues.automation && queues.whatsapp && queues.ai);

const attachQueueLogging = (queueName, queue) => {
  const _recentErrors = new Map();

  queue.on("error", (err) => {
    const key = `${queueName}:${err?.message || String(err)}`;
    const now = Date.now();
    const last = _recentErrors.get(key) || 0;
    if (now - last > 5000) {
      _recentErrors.set(key, now);
      console.error(`Queue error [${queueName}]:`, err);
    }
  });
};

const assertQueueReady = (queue) => {
  if (!queueReady || !allQueuesInitialized() || !queue) {
    throw new Error("Queue system is not ready. Redis/BullMQ must be running.");
  }
};

// Monitor redis connection and try to restore queues after reconnect
redis.on("ready", async () => {
  try {
    console.log("Redis reported ready - ensuring queues are initialized");
    if (!queueReady) {
      await initializeQueues();
      console.log("Queues restored after Redis reconnect");
    }
  } catch (err) {
    console.error(
      "Failed to reinitialize queues after Redis ready:",
      err.message || err,
    );
  }
});

redis.on("error", (err) => {
  queueReady = false;
  console.error(
    "Redis reported error (marking queues not ready):",
    err && err.message ? err.message : err,
  );
});

redis.on("close", () => {
  queueReady = false;
  console.warn("Redis connection closed - queues marked not ready");
});

const ensureQueuesReady = async () => {
  if (queueReady && allQueuesInitialized()) return;
  await initializeQueues();
};

/**
 * Initialize all queues.
 * Startup is intentionally fail-fast: no synchronous execution fallback.
 */
const initializeQueues = async () => {
  if (queueReady && allQueuesInitialized()) {
    return true;
  }

  if (queueInitPromise) {
    return queueInitPromise;
  }

  queueInitPromise = (async () => {
    try {
      await waitForRedisReady();

      if (!queues.automation) {
        queues.automation = new Queue(QUEUE_NAMES.AUTOMATION_EXECUTION, {
          connection: redis,
          ...queueConfig,
        });
        attachQueueLogging(QUEUE_NAMES.AUTOMATION_EXECUTION, queues.automation);
      }

      if (!queues.whatsapp) {
        queues.whatsapp = new Queue(QUEUE_NAMES.WHATSAPP_MESSAGE, {
          connection: redis,
          ...queueConfig,
        });
        attachQueueLogging(QUEUE_NAMES.WHATSAPP_MESSAGE, queues.whatsapp);
      }

      if (!queues.ai) {
        queues.ai = new Queue(QUEUE_NAMES.AI_PROCESSING, {
          connection: redis,
          ...queueConfig,
        });
        attachQueueLogging(QUEUE_NAMES.AI_PROCESSING, queues.ai);
      }

      queueReady = true;
      console.log("Queue system ready - using BullMQ with Redis");
      return true;
    } catch (error) {
      queueReady = false;
      console.error("Queue system failed to start:", error);
      throw error;
    } finally {
      queueInitPromise = null;
    }
  })();

  return queueInitPromise;
};

/**
 * Add automation execution job to queue.
 * Returns ExecutionJob record with job tracking info.
 */
const addAutomationExecutionJob = async (
  automationId,
  userId,
  options = {},
) => {
  try {
    await ensureQueuesReady();
    assertQueueReady(queues.automation);

    const { source = "manual", payload = {} } = options;

    const executionJob = await prisma.executionJob.create({
      data: {
        automationId,
        userId,
        status: "queued",
        source,
        payload: JSON.stringify(payload),
        maxRetries: 3,
      },
    });

    const job = await queues.automation.add(
      `automation-${automationId}`,
      {
        automationId,
        userId,
        executionJobId: executionJob.id,
        source,
        payload,
      },
      {
        ...queueConfig.defaultJobOptions,
        jobId: `${automationId}-${executionJob.id}`,
      },
    );

    console.log("Automation job queued:", {
      jobId: job.id,
      automationId,
      executionJobId: executionJob.id,
    });

    return { ...executionJob, bullJobId: job.id };
  } catch (error) {
    console.error("Error adding automation job:", error);
    throw error;
  }
};

/**
 * Add WhatsApp message job to queue.
 */
const addWhatsAppMessageJob = async (
  to,
  message,
  phoneNumberId = null,
  options = {},
) => {
  try {
    await ensureQueuesReady();
    assertQueueReady(queues.whatsapp);

    const job = await queues.whatsapp.add(
      `whatsapp-${to}`,
      {
        to,
        message,
        phoneNumberId,
        automationId: options.automationId || null,
        executionJobId: options.executionJobId || null,
      },
      queueConfig.defaultJobOptions,
    );

    console.log("WhatsApp message queued:", { jobId: job.id, to });
    return { success: true, jobId: job.id, queued: true };
  } catch (error) {
    console.error("Error adding WhatsApp job:", error);
    throw error;
  }
};

/**
 * Add AI processing job to queue.
 */
const addAIProcessingJob = async (userId, prompt, context = {}) => {
  try {
    await ensureQueuesReady();
    assertQueueReady(queues.ai);

    const aiJob = await prisma.aiJob.create({
      data: {
        userId,
        prompt,
        context: JSON.stringify(context || {}),
        status: "queued",
        maxRetries: 3,
      },
    });

    const job = await queues.ai.add(
      `ai-${userId}`,
      {
        userId,
        prompt,
        context,
        aiJobId: aiJob.id,
      },
      {
        ...queueConfig.defaultJobOptions,
        jobId: `ai-${aiJob.id}`,
      },
    );

    await prisma.aiJob.update({
      where: { id: aiJob.id },
      data: { bullJobId: job.id.toString() },
    });

    console.log("AI job queued:", { jobId: job.id, aiJobId: aiJob.id, userId });
    return { ...aiJob, bullJobId: job.id, queued: true };
  } catch (error) {
    console.error("Error adding AI job:", error);
    throw error;
  }
};

/**
 * Get job status by ID.
 */
const getJobStatus = async (jobId) => {
  try {
    await ensureQueuesReady();
    assertQueueReady(queues.automation);

    const job = await queues.automation.getJob(jobId);
    if (!job) return null;

    return {
      id: job.id,
      status: await job.getState(),
      progress: job.progress,
      attempts: job.attemptsMade,
      data: job.data,
    };
  } catch (error) {
    console.error("Error getting job status:", error);
    throw error;
  }
};

/**
 * Get all pending jobs for an automation.
 */
const getPendingJobsForAutomation = async (automationId) => {
  try {
    await ensureQueuesReady();
    assertQueueReady(queues.automation);

    const jobs = await queues.automation.getJobs(["waiting", "active"], 0, -1);
    return jobs.filter((job) => job.data.automationId === automationId);
  } catch (error) {
    console.error("Error getting pending jobs:", error);
    throw error;
  }
};

/**
 * Clean up old execution jobs (older than 30 days).
 */
const cleanupOldJobs = async () => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await prisma.executionJob.deleteMany({
      where: {
        createdAt: { lt: thirtyDaysAgo },
        status: { in: ["completed", "failed"] },
      },
    });

    console.log("Old jobs cleaned up");
  } catch (error) {
    console.error("Error cleaning up old jobs:", error);
  }
};

module.exports = {
  initializeQueues,
  ensureQueuesReady,
  addAutomationExecutionJob,
  addWhatsAppMessageJob,
  addAIProcessingJob,
  getJobStatus,
  getPendingJobsForAutomation,
  cleanupOldJobs,
  isQueueReady: () => queueReady && allQueuesInitialized(),
};
