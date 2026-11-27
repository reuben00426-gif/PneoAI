const assert = require("node:assert/strict");
const test = require("node:test");
const { UnrecoverableError } = require("bullmq");
const { processAutomationExecution, processWhatsAppMessage } = require("./jobs");

const fakePrisma = (events, initialExecution = { id: "execution-test", status: "queued", result: null }) => {
  const state = { ...initialExecution };
  return {
  executionJob: {
    findUnique: async () => ({ ...state }),
    updateMany: async ({ where, data }) => {
      const allowed = where.status?.in || [];
      if (where.id !== state.id || (allowed.length && !allowed.includes(state.status))) return { count: 0 };
      Object.assign(state, data);
      events.push({ kind: "execution-claim", where, data });
      return { count: 1 };
    },
    update: async ({ where, data }) => { Object.assign(state, data); events.push({ kind: "execution", where, data }); return { id: where.id, ...data }; },
  },
  log: {
    updateMany: async ({ where, data }) => { events.push({ kind: "log-update", where, data }); return { count: 1 }; },
    create: async ({ data }) => { events.push({ kind: "log-create", data }); return { id: "log-test", ...data }; },
  },
  $transaction: async (callback) => callback({
    executionJob: {
      update: async ({ where, data }) => { events.push({ kind: "execution", where, data }); return { id: where.id, ...data }; },
    },
    log: {
      updateMany: async ({ where, data }) => { events.push({ kind: "log-update", where, data }); return { count: 1 }; },
      create: async ({ data }) => { events.push({ kind: "log-create", data }); return { id: "log-test", ...data }; },
    },
  }),
  };
};

const job = (attemptsMade) => ({
  id: "whatsapp-job-test",
  data: { to: "test-recipient", message: "Hello", phoneNumberId: "test-phone", automationId: "automation-test", executionJobId: "execution-test" },
  attemptsMade,
  opts: { attempts: 3 },
});

test("WhatsApp delivery success completes the linked execution and delivery log", async () => {
  const events = [];
  const result = await processWhatsAppMessage(job(0), {
    prisma: fakePrisma(events),
    sendWhatsAppMessage: async () => ({ data: { messages: [{ id: "provider-message-test" }] } }),
  });

  assert.equal(result.success, true);
  assert.equal(events.find((event) => event.kind === "execution-claim").data.status, "sending");
  assert.equal(events.find((event) => event.kind === "execution").data.status, "completed");
  assert.equal(events.filter((event) => event.kind === "log-update").at(-1).data.status, "success");
});

test("WhatsApp automation stays queued until the outbound message is confirmed", async () => {
  const executionUpdates = [];
  const logUpdates = [];
  const db = {
    automation: { findFirst: async () => ({ id: "automation-test", name: "Reply", action: "reply:Hello" }) },
    executionJob: { update: async ({ where, data }) => {
      executionUpdates.push(data);
      return { id: where.id, ...data };
    } },
    log: { update: async ({ data }) => { logUpdates.push(data); } },
  };
  const result = await processAutomationExecution({
    id: "automation-queue-job",
    attemptsMade: 0,
    opts: { attempts: 3 },
    data: {
      automationId: "automation-test",
      userId: "user-test",
      executionJobId: "execution-test",
      source: "whatsapp",
      payload: { whatsapp: { sender: "test-recipient", text: "hello", messageId: "event-test" } },
    },
  }, {
    prisma: db,
    executeAutomation: async () => ({ success: true, status: "success", message: "Hello", replyText: "Hello", log: { id: "log-test" } }),
    createBusinessReply: async ({ staticReply }) => ({ reply: staticReply, mode: "static" }),
    addWhatsAppMessageJob: async () => ({ jobId: "whatsapp-queue-job" }),
  });

  assert.equal(result.success, true);
  assert.equal(executionUpdates.at(-1).status, "queued");
  assert.equal(executionUpdates.at(-1).completedAt, null);
  assert.equal(logUpdates[0].status, "queued");
  assert.match(logUpdates[0].message, /awaiting provider confirmation/);
});

test("WhatsApp queue failure keeps the execution log in retrying state", async () => {
  const executionUpdates = [];
  const logCreates = [];
  const db = {
    automation: { findFirst: async () => ({ id: "automation-test", name: "Reply", action: "reply:Hello" }) },
    executionJob: { update: async ({ where, data }) => { executionUpdates.push(data); return { id: where.id, ...data }; } },
    log: { create: async ({ data }) => { logCreates.push(data); return { id: "log-test", ...data }; } },
  };
  await assert.rejects(processAutomationExecution({
    id: "automation-queue-job",
    attemptsMade: 0,
    opts: { attempts: 3 },
    data: {
      automationId: "automation-test",
      userId: "user-test",
      executionJobId: "execution-test",
      source: "whatsapp",
      payload: { whatsapp: { sender: "test-recipient", text: "hello", messageId: "event-test" } },
    },
  }, {
    prisma: db,
    executeAutomation: async () => ({ success: true, message: "Hello", replyText: "Hello", log: { id: "inner-log" } }),
    createBusinessReply: async ({ staticReply }) => ({ reply: staticReply, mode: "static" }),
    addWhatsAppMessageJob: async () => { throw new Error("temporary queue failure"); },
  }));

  assert.equal(executionUpdates.at(-1).status, "retrying");
  assert.equal(logCreates[0].status, "retrying");
  assert.match(logCreates[0].message, /retrying/);
});

test("definite WhatsApp provider rejection fails without reporting delivery success", async () => {
  const events = [];
  const sendError = Object.assign(new Error("provider rejection"), { statusCode: 400, deliveryOutcome: "rejected", retryable: false });

  await assert.rejects(processWhatsAppMessage(job(0), {
    prisma: fakePrisma(events),
    sendWhatsAppMessage: async () => { throw sendError; },
  }), UnrecoverableError);

  assert.equal(events.filter((event) => event.kind === "execution").at(-1).data.status, "failed");
  assert.equal(events.filter((event) => event.kind === "log-update").at(-1).data.status, "failed");
});

test("transient definite rejection is retried and status and log stay in retrying state", async () => {
  const events = [];
  const sendError = Object.assign(new Error("provider rate limit"), { statusCode: 429, deliveryOutcome: "rejected", retryable: true });
  await assert.rejects(processWhatsAppMessage(job(0), {
    prisma: fakePrisma(events),
    sendWhatsAppMessage: async () => { throw sendError; },
  }), sendError);

  assert.equal(events.filter((event) => event.kind === "execution").at(-1).data.status, "retrying");
  assert.equal(events.filter((event) => event.kind === "log-update").at(-1).data.status, "retrying");
});

test("timeout after a possible provider acceptance is marked unknown and automatic retry stops", async () => {
  const events = [];
  const timeout = Object.assign(new Error("request timeout"), { code: "ETIMEDOUT" });
  await assert.rejects(processWhatsAppMessage(job(0), {
    prisma: fakePrisma(events),
    sendWhatsAppMessage: async () => { throw timeout; },
  }), (error) => error instanceof UnrecoverableError && /outcome unknown/.test(error.message));

  const execution = events.filter((event) => event.kind === "execution").at(-1).data;
  const log = events.filter((event) => event.kind === "log-update").at(-1).data;
  assert.equal(execution.status, "failed");
  assert.equal(execution.error, "delivery_outcome_unknown");
  assert.equal(log.status, "failed");
  assert.match(log.message, /outcome unknown/);
});

test("retry exhaustion after definite rejection records final failure", async () => {
  const events = [];
  const rateLimit = Object.assign(new Error("provider rate limit"), { statusCode: 429, deliveryOutcome: "rejected", retryable: true });
  await assert.rejects(processWhatsAppMessage(job(2), {
    prisma: fakePrisma(events),
    sendWhatsAppMessage: async () => { throw rateLimit; },
  }), rateLimit);
  assert.equal(events.filter((event) => event.kind === "execution").at(-1).data.status, "failed");
  assert.equal(events.filter((event) => event.kind === "log-update").at(-1).data.status, "failed");
});

test("redelivery after worker crash at sending state is marked unknown without a second provider call", async () => {
  const events = [];
  let providerCalls = 0;
  await assert.rejects(processWhatsAppMessage(job(1), {
    prisma: fakePrisma(events, { id: "execution-test", status: "sending", result: null }),
    sendWhatsAppMessage: async () => { providerCalls++; return { data: { messages: [{ id: "unexpected" }] } }; },
  }), (error) => error instanceof UnrecoverableError && /outcome unknown/.test(error.message));

  assert.equal(providerCalls, 0);
  const finalExecutionUpdate = events.filter((event) => event.kind === "execution").at(-1).data;
  assert.equal(finalExecutionUpdate.status, "failed");
  assert.equal(finalExecutionUpdate.error, "delivery_outcome_unknown");
  assert.ok(events.some((event) => event.kind === "log-update" && event.data.status === "failed"));
});

test("redelivery after completed persistence repairs the log without resending", async () => {
  const events = [];
  let providerCalls = 0;
  const result = await processWhatsAppMessage(job(1), {
    prisma: fakePrisma(events, { id: "execution-test", status: "completed", result: JSON.stringify({ whatsappMessageId: "provider-message-test" }) }),
    sendWhatsAppMessage: async () => { providerCalls++; throw new Error("should not be called"); },
  });

  assert.equal(result.duplicate, true);
  assert.equal(result.messageId, "provider-message-test");
  assert.equal(providerCalls, 0);
  assert.equal(events[0].data.status, "success");
});
