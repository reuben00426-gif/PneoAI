const { Worker } = require("bullmq");
const { redis, waitForRedisReady } = require("../queue/config");
const { initializeQueues, closeQueues } = require("../queue/service");
const prisma = require("../prismaClient");

const attachWorkerLogging = (label, worker) => {
  worker.on("active", (job) => {
    console.log(`[${label}] job active`, {
      jobId: job.id,
      attempt: job.attemptsMade + 1,
    });
  });

  worker.on("completed", (job, result) => {
    console.log(`[${label}] job completed`, {
      jobId: job.id,
      success: result?.success !== false,
    });
  });

  worker.on("failed", (job, error) => {
    console.error(`[${label}] job failed`, {
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      errorCode: error.code || error.name || "worker_error",
    });
  });

  worker.on("error", (error) => {
    console.error(`[${label}] worker error`, {
      errorCode: error.code || error.name || "worker_error",
    });
  });
};

const createQueueWorker = async ({
  label,
  queueName,
  processor,
  concurrency,
  lockDuration = 30000,
}) => {
  await waitForRedisReady();
  await initializeQueues();

  const safeConcurrency = Number.isInteger(concurrency) && concurrency > 0 ? Math.min(concurrency, 50) : 1;
  const worker = new Worker(queueName, processor, {
    connection: redis,
    concurrency: safeConcurrency,
    settings: {
      lockDuration,
      lockRenewTime: Math.floor(lockDuration / 2),
      maxStalledCount: 2,
      stalledInterval: 5000,
      retryProcessDelay: 5000,
    },
  });

  attachWorkerLogging(label, worker);

  const shutdown = async (signal) => {
    console.log(`${signal} received: closing ${label} worker`);
    try {
      await worker.close();
      await closeQueues();
      await prisma.$disconnect();
      process.exit(0);
    } catch (error) {
      console.error(`${label} worker shutdown failed:`, error);
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  console.log(`${label} worker listening`, {
    queueName,
    concurrency: safeConcurrency,
  });

  return worker;
};

module.exports = { createQueueWorker };
