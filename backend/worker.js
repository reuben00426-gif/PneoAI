/**
 * Background Worker Process
 * Runs continuously and processes jobs from all queues.
 * Start with: node worker.js
 */
const { Queue, Worker } = require("bullmq");
const {
  redis,
  queueConfig,
  QUEUE_NAMES,
  waitForRedisReady,
} = require("./queue/config");
const prisma = require("./prismaClient");
const { initializeQueues, closeQueues } = require("./queue/service");
const {
  processAutomationExecution,
  processWhatsAppMessage,
  processAIProcessing,
} = require("./queue/jobs");

console.log("Starting Background Worker...");

let automationQueue;
let whatsappQueue;
let aiQueue;
let automationWorker;
let whatsappWorker;
let aiWorker;

const attachQueueLogging = (queueName, queue) => {
  queue.on("error", (err) => {
    console.error(`Queue error [${queueName}]:`, { errorCode: err.code || err.name || "queue_error" });
  });
};

const attachWorkerLogging = (label, worker) => {
  worker.on("active", (job) => {
    console.log(`[${label}] Job ${job.id} is now active`);
  });

  worker.on("completed", (job) => {
    console.log(`[${label}] Job ${job.id} completed successfully`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[${label}] Job ${job?.id} failed`, { errorCode: err.code || err.name || "job_error" });
  });

  worker.on("error", (err) => {
    console.error(`Worker error [${label}]:`, { errorCode: err.code || err.name || "worker_error" });
  });
};

const startWorker = async () => {
  await waitForRedisReady();
  await initializeQueues();

  automationQueue = new Queue(QUEUE_NAMES.AUTOMATION_EXECUTION, {
    connection: redis,
    ...queueConfig,
  });

  whatsappQueue = new Queue(QUEUE_NAMES.WHATSAPP_MESSAGE, {
    connection: redis,
    ...queueConfig,
  });

  aiQueue = new Queue(QUEUE_NAMES.AI_PROCESSING, {
    connection: redis,
    ...queueConfig,
  });

  attachQueueLogging(QUEUE_NAMES.AUTOMATION_EXECUTION, automationQueue);
  attachQueueLogging(QUEUE_NAMES.WHATSAPP_MESSAGE, whatsappQueue);
  attachQueueLogging(QUEUE_NAMES.AI_PROCESSING, aiQueue);

  automationWorker = new Worker(
    QUEUE_NAMES.AUTOMATION_EXECUTION,
    async (job) => processAutomationExecution(job),
    {
      connection: redis,
      concurrency: parseInt(process.env.WORKER_CONCURRENCY || "5", 10),
      settings: {
        lockDuration: 30000,
        lockRenewTime: 15000,
        maxStalledCount: 2,
        stalledInterval: 5000,
        retryProcessDelay: 5000,
      },
    },
  );

  whatsappWorker = new Worker(
    QUEUE_NAMES.WHATSAPP_MESSAGE,
    async (job) => processWhatsAppMessage(job),
    {
      connection: redis,
      concurrency: parseInt(process.env.WHATSAPP_CONCURRENCY || "3", 10),
      settings: {
        lockDuration: 30000,
        lockRenewTime: 15000,
        maxStalledCount: 2,
        stalledInterval: 5000,
        retryProcessDelay: 5000,
      },
    },
  );

  aiWorker = new Worker(
    QUEUE_NAMES.AI_PROCESSING,
    async (job) => processAIProcessing(job),
    {
      connection: redis,
      concurrency: parseInt(process.env.AI_CONCURRENCY || "2", 10),
      settings: {
        lockDuration: 60000,
        lockRenewTime: 30000,
        maxStalledCount: 2,
        stalledInterval: 5000,
        retryProcessDelay: 5000,
      },
    },
  );

  attachWorkerLogging("AUTOMATION", automationWorker);
  attachWorkerLogging("WHATSAPP", whatsappWorker);
  attachWorkerLogging("AI", aiWorker);

  console.log("Background Worker started and listening for jobs");
  console.log(`Automation concurrency: ${process.env.WORKER_CONCURRENCY || 5}`);
  console.log(`WhatsApp concurrency: ${process.env.WHATSAPP_CONCURRENCY || 3}`);
  console.log(`AI concurrency: ${process.env.AI_CONCURRENCY || 2}`);
};

const shutdown = async (signal) => {
  console.log(`${signal} signal received: closing worker gracefully`);

  try {
    await automationWorker?.close();
    await whatsappWorker?.close();
    await aiWorker?.close();
    await automationQueue?.close();
    await whatsappQueue?.close();
    await aiQueue?.close();
    await closeQueues();
    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Error during shutdown:", { errorCode: error.code || error.name || "shutdown_error" });
    process.exit(1);
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startWorker().catch(async (error) => {
  console.error("Worker failed to start:", { errorCode: error.code || error.name || "startup_error" });
  await prisma.$disconnect();
  process.exit(1);
});
