/**
 * Queue Job Handlers
 * Defines all job processor functions used by isolated workers.
 */
const prisma = require("../prismaClient");
const {
  executeAutomation,
  getReplyTextFromAction,
} = require("../services/executionEngine");
const { sendWhatsAppMessage } = require("../services/whatsapp");
const { generateAutomationFromText } = require("../services/aiAutomationGenerator");
const { addWhatsAppMessageJob } = require("./service");

const getAttempt = (job) => job.attemptsMade + 1;
const isFinalAttempt = (job) => getAttempt(job) >= (job.opts.attempts || 1);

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

const updateExecutionJob = async (id, data) => {
  if (!id) return null;

  try {
    return await prisma.executionJob.update({
      where: { id },
      data,
    });
  } catch (error) {
    console.error("ExecutionJob update failed:", {
      id,
      error: error.message,
    });
    return null;
  }
};

/**
 * AUTOMATION EXECUTION JOB
 */
const processAutomationExecution = async (job) => {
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
    const automation = await prisma.automation.findFirst({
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
    });

    const result = await executeAutomation(automation, {
      source,
      payload,
    });

    const executionTime = (Date.now() - startedAtMs) / 1000;
    let whatsappJobId = null;

    if (source === "whatsapp") {
      const whatsappMessage = payload.whatsapp || payload;
      const reply = result.replyText || getReplyTextFromAction(automation.action);

      if (!result.success) {
        throw new Error(result.message || "WhatsApp automation failed");
      }

      if (!whatsappMessage.sender) {
        throw new Error("WhatsApp sender is missing");
      }

      if (!reply) {
        throw new Error("WhatsApp reply text is empty");
      }

      const whatsappJob = await addWhatsAppMessageJob(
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

    await updateExecutionJob(executionJobId, {
      status: result.success ? "completed" : "failed",
      result: JSON.stringify({ ...result, whatsappJobId }),
      completedAt: new Date(),
    });

    if (result.log?.id) {
      await prisma.log.update({
        where: { id: result.log.id },
        data: {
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
      error: error.message,
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    await updateExecutionJob(executionJobId, {
      status: finalAttempt ? "failed" : "retrying",
      error: error.message,
      retryCount: getAttempt(job),
      completedAt: finalAttempt ? new Date() : null,
    });

    await prisma.log.create({
      data: {
        automationId,
        status: "failed",
        message: `Automation execution failed: ${error.message}`,
        jobId: executionJobId,
        retryCount: getAttempt(job),
        errorMessage: error.message,
      },
    });

    throw error;
  }
};

/**
 * WHATSAPP MESSAGE JOB
 */
const processWhatsAppMessage = async (job) => {
  const { to, message, phoneNumberId, automationId, executionJobId } = job.data;
  const startedAtMs = Date.now();

  logJobEvent("whatsapp", "job_started", {
    jobId: job.id,
    to,
    automationId,
    executionJobId,
    attempt: getAttempt(job),
  });

  try {
    const result = await sendWhatsAppMessage(to, message, phoneNumberId);
    const executionTime = (Date.now() - startedAtMs) / 1000;

    if (automationId) {
      await prisma.log.create({
        data: {
          automationId,
          status: "success",
          message: `WhatsApp message sent to ${to}`,
          jobId: executionJobId || null,
          retryCount: job.attemptsMade,
          executionTime,
        },
      });
    }

    logJobEvent("whatsapp", "job_completed", {
      jobId: job.id,
      to,
      automationId,
      executionTime,
    });

    return {
      success: true,
      messageId: result.data?.messages?.[0]?.id,
    };
  } catch (error) {
    const finalAttempt = isFinalAttempt(job);

    logJobEvent("whatsapp", "job_failed", {
      jobId: job.id,
      to,
      automationId,
      attempt: getAttempt(job),
      finalAttempt,
      error: error.message,
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    if (automationId) {
      await prisma.log.create({
        data: {
          automationId,
          status: "failed",
          message: `WhatsApp send failed: ${error.message}`,
          jobId: executionJobId || null,
          retryCount: getAttempt(job),
          errorMessage: error.message,
        },
      });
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
      error: error.message,
      executionTime: (Date.now() - startedAtMs) / 1000,
    });

    if (aiJobId) {
      await prisma.aiJob.update({
        where: { id: aiJobId },
        data: {
          status: finalAttempt ? "failed" : "retrying",
          error: error.message,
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
