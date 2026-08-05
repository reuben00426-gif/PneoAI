const prisma = require("../prismaClient");

/**
 * Safely stringify payloads for logs
 */
const safeJson = (value) => {
  try {
    return JSON.stringify(value ?? {});
  } catch (error) {
    return "[unserializable payload]";
  }
};

const normalizePayload = (action) => {
  const value =
    action?.payload ??
    action?.message ??
    action?.text ??
    action?.body ??
    action?.value ??
    "";

  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  return String(value).trim();
};

/**
 * Normalize automation action into consistent format
 * Supports:
 * - "reply:Hello"
 * - "message:Hello"
 * - { type: "reply", payload: "Hello" }
 * - JSON string '{"type":"reply","payload":"Hello"}'
 * - plain string "Hello"
 */
const parseAction = (action) => {
  // CASE 1: already object
  if (typeof action === "object" && action !== null) {
    if (Array.isArray(action)) {
      return parseAction(action[0] ?? "");
    }

    return {
      type: String(action.type || "message").trim().toLowerCase(),
      payload: normalizePayload(action),
      raw: action,
    };
  }

  const raw = String(action || "").trim();

  // CASE 2: empty action fallback
  if (!raw) {
    return { type: "message", payload: "", raw };
  }

  // CASE 3: serialized object from Prisma/string-only clients
  if (
    (raw.startsWith("{") && raw.endsWith("}")) ||
    (raw.startsWith("[") && raw.endsWith("]"))
  ) {
    try {
      return parseAction(JSON.parse(raw));
    } catch (error) {
      console.warn("parseAction JSON parse failed; using plain string", {
        action: raw,
        error: error.message,
      });
    }
  }

  // CASE 4: "type:payload"
  if (raw.includes(":")) {
    const [type, ...rest] = raw.split(":");
    const normalizedType = (type || "message").trim().toLowerCase();
    const supportedTypes = ["reply", "message", "log", "save_log"];

    if (!supportedTypes.includes(normalizedType)) {
      return {
        type: "message",
        payload: raw,
        raw,
      };
    }

    return {
      type: normalizedType,
      payload: rest.join(":").trim(),
      raw,
    };
  }

  // CASE 5: plain string -> treat as message
  return {
    type: "message",
    payload: raw,
    raw,
  };
};

/**
 * Extract reply text safely
 */
const getReplyTextFromAction = (action) => {
  const parsed = parseAction(action);
  const { type, payload } = parsed;

  const allowed = ["message", "reply"];

  if (!allowed.includes(type)) {
    console.log("getReplyTextFromAction skipped non-reply action", {
      type,
      payloadPresent: Boolean(payload),
    });
    return null;
  }

  // IMPORTANT: no fake fallback text
  if (!payload || payload.trim().length === 0) {
    console.log("getReplyTextFromAction found empty reply payload", {
      type,
      parsed,
    });
    return null;
  }

  return payload;
};

/**
 * Core automation engine
 */
const executeAutomation = async (automation, options = {}) => {
  const { source = "manual", payload = null } = options;

  let status = "success";
  let message = "";
  let replyText = null;
  let parsed = null;

  try {
    parsed = parseAction(automation.action);
    const { type, payload: actionPayload } = parsed;

    const finalPayload =
      actionPayload || `Automation ${automation.name} executed`;

    console.log("executeAutomation parsed action", {
      automationId: automation.id,
      automationName: automation.name,
      source,
      type,
      payloadPresent: Boolean(actionPayload),
    });

    switch (type) {
      case "log":
        console.log(`Automation[${automation.id}] log:`, finalPayload);
        message = `Logged: ${finalPayload}`;
        break;

      case "message":
        message =
          source === "whatsapp"
            ? finalPayload
            : `Simulated message: ${finalPayload}`;
        replyText = finalPayload;
        break;

      case "reply":
        message = finalPayload;
        replyText = finalPayload;
        break;

      case "save_log":
        message = finalPayload || `Saved log for automation ${automation.name}`;
        break;

      default:
        status = "failed";
        message = `Unsupported action type: ${type}`;
    }
  } catch (error) {
    console.error("Automation error:", error);
    status = "failed";
    message = "Automation run failed";
  }

  // attach context safely
  if (source === "webhook") {
    message += `. Webhook payload: ${safeJson(payload)}`;
  } else if (source === "whatsapp") {
    message += `. WhatsApp payload: ${safeJson(payload)}`;
  }

  const log = await prisma.log.create({
    data: {
      automationId: automation.id,
      message,
      status,
    },
  });

  return {
    success: status === "success",
    status,
    message,
    replyText,
    parsedAction: parsed,
    log,
  };
};

module.exports = {
  executeAutomation,
  getReplyTextFromAction,
  parseAction,
};
