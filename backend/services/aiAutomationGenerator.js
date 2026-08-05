const { sanitizeString } = require("../middleware/validation");

const ACTION_PREFIXES = ["reply", "message", "log", "save_log"];
const TRIGGER_TYPES = ["manual", "webhook", "whatsapp_message"];
const AI_MODE = process.env.OPENAI_API_KEY ? "OPENAI" : "MOCK";

console.log(`AI Automation Builder running in ${AI_MODE} mode`);

const createAiError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const normalizeText = (value, field, maxLength) =>
  sanitizeString(String(value || ""), field, maxLength);

const normalizeAction = (value) => {
  const action = normalizeText(value, "Action", 500);
  const [rawPrefix] = action.split(":");
  const prefix = String(rawPrefix || "").trim().toLowerCase();

  if (!ACTION_PREFIXES.includes(prefix) || !action.includes(":")) {
    return `message:${action}`;
  }

  const payload = action.slice(action.indexOf(":") + 1).trim();
  if (!payload) {
    throw createAiError("AI output action is incomplete.");
  }

  return `${prefix}:${payload}`;
};

const inferTriggerType = (automation) => {
  const explicit = String(automation.triggerType || "").trim().toLowerCase();
  if (TRIGGER_TYPES.includes(explicit)) return explicit;

  const combined = `${automation.trigger || ""} ${automation.action || ""}`.toLowerCase();
  if (
    combined.includes("whatsapp") ||
    combined.includes("customer asks") ||
    combined.includes("message")
  ) {
    return "whatsapp_message";
  }

  if (combined.includes("webhook")) return "webhook";
  return "manual";
};

const validateAutomationDraft = (draft) => {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
    throw createAiError("AI did not return a usable automation.");
  }

  const automation = {
    name: normalizeText(draft.name, "Automation name", 100),
    trigger: normalizeText(draft.trigger, "Trigger", 100),
    action: normalizeAction(draft.action),
  };

  automation.triggerType = inferTriggerType({ ...draft, ...automation });
  return automation;
};

const extractResponseText = (response) => {
  if (typeof response.output_text === "string") return response.output_text;

  const chunks = [];
  for (const item of response.output || []) {
    for (const content of item.content || []) {
      if (typeof content.text === "string") chunks.push(content.text);
    }
  }

  return chunks.join("").trim();
};

const parseAiJson = (response) => {
  const text = extractResponseText(response);
  if (!text) {
    throw createAiError("AI returned an empty response.", 502);
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw createAiError("AI returned invalid JSON. Please try again.", 502);
  }
};

const generateMockAutomation = (instruction) => {
  const normalizedInstruction = instruction.toLowerCase();

  if (
    normalizedInstruction.includes("hello") ||
    normalizedInstruction.includes("greet")
  ) {
    return validateAutomationDraft({
      name: "Greeting Automation",
      trigger: "hello",
      action: "reply:Hello! How can we help you today?",
      triggerType: "whatsapp_message",
    });
  }

  if (
    normalizedInstruction.includes("price") ||
    normalizedInstruction.includes("pricing") ||
    normalizedInstruction.includes("cost")
  ) {
    return validateAutomationDraft({
      name: "Price Inquiry Automation",
      trigger: "price",
      action:
        "reply:Thank you for your interest. Please contact us for pricing details.",
      triggerType: "whatsapp_message",
    });
  }

  return validateAutomationDraft({
    name: "Customer Reply Automation",
    trigger: "message",
    action: "reply:Thank you for your message. We will get back to you soon.",
    triggerType: "whatsapp_message",
  });
};

const generateAutomationFromText = async (text) => {
  const instruction = normalizeText(text, "Automation description", 1000);

  if (!process.env.OPENAI_API_KEY) {
    return generateMockAutomation(instruction);
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions:
        "Convert natural language into one simple SaaS automation. Return only JSON that matches the schema. Use action strings in the format reply:message, message:message, log:message, or save_log:message. For customer or inbound message requests, prefer triggerType whatsapp_message and trigger keywords such as price, pricing, cost, details.",
      input: instruction,
      max_output_tokens: 350,
      text: {
        format: {
          type: "json_schema",
          name: "automation_draft",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["name", "trigger", "action", "triggerType"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 100 },
              trigger: { type: "string", minLength: 1, maxLength: 100 },
              action: { type: "string", minLength: 1, maxLength: 500 },
              triggerType: {
                type: "string",
                enum: TRIGGER_TYPES,
              },
            },
          },
        },
      },
    }),
  });

  let data = {};
  try {
    data = await response.json();
  } catch (error) {
    data = {};
  }

  if (!response.ok) {
    const message =
      data.error?.message ||
      "AI could not generate an automation. Please try again.";
    throw createAiError(message, response.status >= 500 ? 502 : 400);
  }

  return validateAutomationDraft(parseAiJson(data));
};

module.exports = {
  generateAutomationFromText,
  validateAutomationDraft,
};
