const { QUEUE_NAMES } = require("../queue/config");
const { processAutomationExecution } = require("../queue/jobs");
const { createQueueWorker } = require("./createWorker");

const dotenv = require("dotenv");
dotenv.config();

createQueueWorker({
  label: "AUTOMATION",
  queueName: QUEUE_NAMES.AUTOMATION_EXECUTION,
  processor: processAutomationExecution,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || "5", 10),
}).catch(async (error) => {
  console.error("Automation worker failed to start:", error);
  process.exit(1);
});
