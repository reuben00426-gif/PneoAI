/**
 * Queue Job Handlers
 * Defines all job processor functions used by isolated workers.
 */
const prisma = require("../prismaClient");
const crypto = require("crypto");
const { UnrecoverableError } = require("bullmq");
const {
  executeAutomation,
  getReplyTextFromAction,
} = require("../services/executionEngine");
const { sendWhatsAppMessage } = require("../services/whatsapp");
const { generateAutomationFromText } = require("../services/aiAutomationGenerator");
const { addWhatsAppMessageJob } = require("./service");
const { createBusinessReply } = require("../services/businessAssistant");

const getAttempt = (job) => job.attemptsMade + 1;
const isFinalAttempt = (job) => getAttempt(job) >= (job.opts.attempts || 1);
const getSafeErrorCode = (error) => error?.code ||
  (error?.statusCode ? `provider_status_${error.statusCode}` : error?.name) || "job_error";

const logJobEvent = (queueName, event, details = {}) => {
  console.log(
    JSON.stringify({
      queue: queueName,
      event,
      timestamp: new Date().toISOString(),
      ...details,
    }),
  );
};

const updateExecutionJob = async (id, data, db = prisma) => {
  if (!id) return null;

  try {
    return await db.executionJob.update({
      where: { id },
      data,
    });
  } catch (error) {
    console.error("ExecutionJob update failed:", {
      id,
      errorCode: getSafeErrorCode(error),
    });
    return null;
  }
};

/**
 * AUTOMATION EXECUTION JOB
 */
const processAutomationExecution = async (job, dependencies = {}) => {
  const db = dependencies.prisma || prisma;
  const runAutomation = dependencies.executeAutomation || executeAutomation;
  const queueWhatsAppMessage = dependencies.addWhatsAppMessageJob || addWhatsAppMessageJob;
  const createReply = dependencies.createBusinessReply || createBusinessReply;
  const { automationId, userId, source = "queue", payload = {} } = job.data;
  const executionJobId = job.data.executionJobId;
  const startedAtMs = Date.now();

  logJobEvent("automation", "job_started", {
    jobId: job.id,
    automationId,
    executionJobId,
    attempt: getAttempt(job),
  });

  try {
    const automation = await db.automation.findFirst({
      where: { id: automationId, userId },
    });

    if (!automation) {
      throw new Error("Automation not found or access denied");
    }

    const executionJob = await updateExecutionJob(executionJobId, {
      status: "running",
      startedAt: new Date(),
      bullJobId: job.id.toString(),
      retryCount: job.attemptsMade,
    }, db);

    const result = await runAutomation(automation, {
      source,
      payload,
    });

    const executionTime = (Date.now() - startedAtMs) / 1000;
    let whatsappJobId = null;

    if (source === "whatsapp") {
      const whatsappMessage = payload.whatsapp || payload;
      let reply = result.replyText || getReplyTextFromAction(automation.action);

      if (!result.success) {
        throw new Error(result.message || "WhatsApp automation failed");
      }

      if (!whatsappMessage.sender) {
        throw new Error("WhatsApp sender is missing");
      }

      if (!reply) {
        throw new Error("WhatsApp reply text is empty");
      }

      const assistantReply = await createReply({
        prisma: db,
        userId,
        question: String(whatsappMessage.text || "").slice(0, 2000),
        staticReply: reply,
      });
      reply = assistantReply.reply;
      if (assistantReply.mode !== "static") {
        logJobEvent("whatsapp", "business_assistant_decision", {
          jobId: job.id,
          automationId: automation.id,
          mode: assistantReply.mode,
          sourceCount: assistantReply.sources?.length || 0,
          errorCode: assistantReply.errorCode,
        });
      }
      if (assistantReply.escalate) {
        const eventId = String(whatsappMessage.messageId || executionJobId || job.id);
        const sourceEventId = crypto.createHash("sha256").update(eventId).digest("hex");
        await db.followUp.upsert({
          where: { userId_sourceEventId: { userId, sourceEventId } },
          create: { userId, sourceEventId, title: "Review escalated WhatsApp inquiry", dueAt: new Date(), status: "pending" },
          update: {},
        });
      }

      const whatsappJob = await queueWhatsAppMessage(
        whatsappMessage.sender,
        reply,
        whatsappMessage.phoneNumberId,
        {
          automationId: automation.id,
          executionJobId: executionJob?.id || executionJobId,
        },
      );

      whatsappJobId = whatsappJob.jobId;
    }

    const deliveryPending = source === "whatsapp" && Boolean(whatsappJobId);
    await updateExecutionJob(executionJobId, {
      status: deliveryPending ? "queued" : result.success ? "completed" : "failed",
      result: JSON.stringify({ ...result, whatsappJobId }),
      completedAt: deliveryPending ? null : new Date(),
    }, db);

    if (result.log?.id) {
      await db.log.update({
        where: { id: result.log.id },
        data: {
          status: deliveryPending ? "queued" : result.success ? "success" : "failed",
          message: deliveryPending
            ? "WhatsApp delivery queued; awaiting provider confirmation."
            : result.message,
          executionTime,
          jobId: executionJob?.id || executionJobId,
          retryCount: job.attemptsMade,
        },
      });
    }

    logJobEvent("automation", "job_completed", {
      jobId: job.id,
      automationId,
      executionJobId,
      executionTime,
      whatsappJobId,
    });

    return {
      success: result.success,
      message: result.message,
      executionTime,
      logId: result.log?.id,
      whatsappJobId,
    };
  } catch (error) {
    const finalAttempt = isFinalAttempt(job);

    logJobEvent("automation", "job_failed", {
      jobId: job.id,
      automationId,
      executionJobId,
      attempt: getAttempt(job),
      finalAttempt,
      errorCode: getSafeErrorCode(error),
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    await updateExecutionJob(executionJobId, {
      status: finalAttempt ? "failed" : "retrying",
      error: getSafeErrorCode(error),
      retryCount: getAttempt(job),
      completedAt: finalAttempt ? new Date() : null,
    }, db);

    await db.log.create({
      data: {
        automationId,
        status: finalAttempt ? "failed" : "retrying",
        message: finalAttempt ? "Automation execution failed" : "Automation execution retrying",
        jobId: executionJobId,
        retryCount: getAttempt(job),
        errorMessage: getSafeErrorCode(error),
      },
    });

    throw error;
  }
};

/**
 * WHATSAPP MESSAGE JOB
 */
const processWhatsAppMessage = async (job, dependencies = {}) => {
  const { to, message, phoneNumberId, automationId, executionJobId } = job.data;
  const db = dependencies.prisma || prisma;
  const sendMessage = dependencies.sendWhatsAppMessage || sendWhatsAppMessage;
  const startedAtMs = Date.now();

  logJobEvent("whatsapp", "job_started", {
    jobId: job.id,
    automationId,
    executionJobId,
    attempt: getAttempt(job),
  });

  try {
    if (!executionJobId) {
      throw new UnrecoverableError("WhatsApp delivery requires a durable execution record");
    }

    const priorExecution = await db.executionJob.findUnique({
      where: { id: executionJobId },
      select: { id: true, status: true, result: true },
    });
    if (!priorExecution) {
      throw new UnrecoverableError("WhatsApp delivery execution record was not found");
    }

    // A worker may have died after provider acceptance but before it persisted
    // the response. Never resend a job whose durable state says a send began.
    if (priorExecution.status === "sending") {
      throw new UnrecoverableError("Previous WhatsApp send has an unknown outcome; refusing automatic redelivery");
    }

    if (priorExecution.status === "completed") {
      const priorResult = JSON.parse(priorExecution.result || "{}");
      if (!priorResult.whatsappMessageId) {
        throw new UnrecoverableError("Completed WhatsApp execution has no provider message identifier");
      }
      if (automationId) {
        await db.log.updateMany({
          where: { automationId, jobId: executionJobId, status: { in: ["queued", "retrying", "sending"] } },
          data: { status: "success", message: "WhatsApp message delivered", errorMessage: null },
        });
      }
      return { success: true, messageId: priorResult.whatsappMessageId, duplicate: true };
    }

    if (!["queued", "retrying"].includes(priorExecution.status)) {
      throw new UnrecoverableError("WhatsApp execution is not eligible for delivery");
    }

    const claim = await db.executionJob.updateMany({
      where: { id: executionJobId, status: { in: ["queued", "retrying"] } },
      data: {
        status: "sending",
        startedAt: new Date(),
        retryCount: job.attemptsMade,
        completedAt: null,
      },
    });
    if (claim.count !== 1) {
      throw new UnrecoverableError("WhatsApp execution was claimed by another delivery attempt");
    }

    if (automationId) {
      await db.log.updateMany({
        where: { automationId, jobId: executionJobId, status: { in: ["queued", "retrying"] } },
        data: { status: "sending", message: "WhatsApp delivery request started" },
      });
    }

    const result = await sendMessage(to, message, phoneNumberId);
    const executionTime = (Date.now() - startedAtMs) / 1000;
    const providerMessageId = result.data?.messages?.[0]?.id;
    if (!providerMessageId) {
      throw new UnrecoverableError("WhatsApp provider response did not confirm a message identifier");
    }

    await db.$transaction(async (tx) => {
      await tx.executionJob.update({
        where: { id: executionJobId },
        data: {
          status: "completed",
          result: JSON.stringify({ whatsappMessageId: providerMessageId }),
          error: null,
          completedAt: new Date(),
        },
      });

      if (automationId) {
        const updated = await tx.log.updateMany({
          where: { automationId, jobId: executionJobId, status: { in: ["queued", "retrying", "sending"] } },
          data: { status: "success", message: "WhatsApp message delivered", retryCount: job.attemptsMade, executionTime, errorMessage: null },
        });
        if (!updated.count) {
          await tx.log.create({ data: {
            automationId,
            status: "success",
            message: "WhatsApp message delivered",
            jobId: executionJobId,
            retryCount: job.attemptsMade,
            executionTime,
          } });
        }
      }
    });

    logJobEvent("whatsapp", "job_completed", {
      jobId: job.id,
      automationId,
      executionTime,
    });

    return {
      success: true,
      messageId: providerMessageId,
    };
  } catch (error) {
    const ambiguous = error.deliveryOutcome === "unknown" || !error.deliveryOutcome;
    const retryAllowed = error.retryable === true;
    const finalAttempt = !retryAllowed || isFinalAttempt(job);
    const errorCode = ambiguous ? "delivery_outcome_unknown" : getSafeErrorCode(error);
    const deliveryStatus = finalAttempt ? "failed" : "retrying";
    const deliveryMessage = ambiguous
      ? "WhatsApp delivery outcome unknown; automatic retry stopped to avoid a duplicate message"
      : finalAttempt
        ? "WhatsApp provider rejected the message; retry limit reached"
        : "WhatsApp provider rejected the message; retrying";

    await updateExecutionJob(executionJobId, {
      status: deliveryStatus,
      error: errorCode,
      retryCount: getAttempt(job),
      completedAt: finalAttempt ? new Date() : null,
    }, db);

    logJobEvent("whatsapp", "job_failed", {
      jobId: job.id,
      automationId,
      attempt: getAttempt(job),
      finalAttempt,
      errorCode,
      deliveryOutcome: ambiguous ? "unknown" : "rejected",
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    if (automationId) {
      const updated = executionJobId
        ? await db.log.updateMany({
            where: { automationId, jobId: executionJobId, status: { in: ["queued", "retrying"] } },
            data: {
              status: deliveryStatus,
              message: deliveryMessage,
              retryCount: getAttempt(job),
              errorMessage: errorCode,
            },
          })
        : { count: 0 };
      if (!updated.count) {
        await db.log.create({ data: {
          automationId,
          status: deliveryStatus,
          message: deliveryMessage,
          jobId: executionJobId || null,
          retryCount: getAttempt(job),
          errorMessage: errorCode,
        } });
      }
    }

    if (!retryAllowed && !isFinalAttempt(job)) {
      throw new UnrecoverableError(deliveryMessage);
    }
    throw error;
  }
};

/**
 * AI PROCESSING JOB
 */
const processAIProcessing = async (job) => {
  const { userId, prompt, context, aiJobId } = job.data;
  const startedAtMs = Date.now();

  logJobEvent("ai", "job_started", {
    jobId: job.id,
    aiJobId,
    userId,
    attempt: getAttempt(job),
  });

  try {
    if (aiJobId) {
      await prisma.aiJob.update({
        where: { id: aiJobId },
        data: {
          status: "running",
          startedAt: new Date(),
          retryCount: job.attemptsMade,
          bullJobId: job.id.toString(),
        },
      });
    }

    const automation = await generateAutomationFromText(prompt);
    const executionTime = (Date.now() - startedAtMs) / 1000;

    if (aiJobId) {
      await prisma.aiJob.update({
        where: { id: aiJobId },
        data: {
          status: "completed",
          result: JSON.stringify(automation),
          completedAt: new Date(),
        },
      });
    }

    logJobEvent("ai", "job_completed", {
      jobId: job.id,
      aiJobId,
      userId,
      executionTime,
    });

    return {
      success: true,
      automation,
    };
  } catch (error) {
    const finalAttempt = isFinalAttempt(job);

    logJobEvent("ai", "job_failed", {
      jobId: job.id,
      aiJobId,
      userId,
      attempt: getAttempt(job),
      finalAttempt,
      errorCode: getSafeErrorCode(error),
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    if (aiJobId) {
      await prisma.aiJob.update({
        where: { id: aiJobId },
        data: {
          status: finalAttempt ? "failed" : "retrying",
          error: getSafeErrorCode(error),
          retryCount: getAttempt(job),
          completedAt: finalAttempt ? new Date() : null,
        },
      });
    }

    throw error;
  }
};

module.exports = {
  processAutomationExecution,
  processWhatsAppMessage,
  processAIProcessing,
};
