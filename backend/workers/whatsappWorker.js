const { QUEUE_NAMES } = require("../queue/config");
const { processWhatsAppMessage } = require("../queue/jobs");
const { createQueueWorker } = require("./createWorker");

const dotenv = require("dotenv");
dotenv.config();

createQueueWorker({
  label: "WHATSAPP",
  queueName: QUEUE_NAMES.WHATSAPP_MESSAGE,
  processor: processWhatsAppMessage,
  concurrency: parseInt(process.env.WHATSAPP_CONCURRENCY || "3", 10),
}).catch((error) => {
  console.error("WhatsApp worker failed to start:", error);
  process.exit(1);
});
