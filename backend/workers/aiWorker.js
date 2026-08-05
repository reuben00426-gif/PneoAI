const { QUEUE_NAMES } = require("../queue/config");
const { processAIProcessing } = require("../queue/jobs");
const { createQueueWorker } = require("./createWorker");

const dotenv = require("dotenv");
dotenv.config();

createQueueWorker({
  label: "AI",
  queueName: QUEUE_NAMES.AI_PROCESSING,
  processor: processAIProcessing,
  concurrency: parseInt(process.env.AI_CONCURRENCY || "2", 10),
  lockDuration: 60000,
}).catch((error) => {
  console.error("AI worker failed to start:", error);
  process.exit(1);
});
