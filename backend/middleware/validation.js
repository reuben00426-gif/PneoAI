const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const createValidationError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const sanitizeString = (value, field, maxLength) => {
  if (typeof value !== "string") {
    throw createValidationError(`${field} must be text`);
  }

  const sanitized = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!sanitized) {
    throw createValidationError(`${field} is required`);
  }

  if (sanitized.length > maxLength) {
    throw createValidationError(`${field} must be ${maxLength} characters or less`);
  }

  return sanitized;
};

const validateAuthBody = ({ requireStrongPassword = false } = {}) => {
  return (req, res, next) => {
    try {
      const email = sanitizeString(req.body?.email, "Email", 254).toLowerCase();
      const password = sanitizeString(req.body?.password, "Password", 128);

      if (!emailPattern.test(email)) {
        throw createValidationError("Enter a valid email address");
      }

      if (requireStrongPassword && password.length < 8) {
        throw createValidationError("Password must be at least 8 characters");
      }

      req.validatedBody = { email, password };
      return next();
    } catch (error) {
      return next(error);
    }
  };
};

const validateAutomationBody = (req, res, next) => {
  try {
    const triggerType = req.body?.triggerType || "manual";
    const allowedTriggerTypes = ["manual", "webhook", "whatsapp_message"];
    if (!allowedTriggerTypes.includes(triggerType)) {
      throw createValidationError("Trigger type is invalid");
    }

    const name = sanitizeString(req.body?.name, "Automation name", 100);
    const trigger = sanitizeString(req.body?.trigger, "Trigger", 100);
    const action = sanitizeString(req.body?.action, "Action", 500);
    let actionType;
    let actionPayload;

    if (action.startsWith("{") && action.endsWith("}")) {
      let parsed;
      try { parsed = JSON.parse(action); } catch (_) { throw createValidationError("Action must be valid JSON or type:payload text"); }
      actionType = String(parsed?.type || "message").trim().toLowerCase();
      actionPayload = parsed?.payload ?? parsed?.message ?? parsed?.text ?? parsed?.body ?? parsed?.value;
    } else {
      const separator = action.indexOf(":");
      actionType = separator < 0 ? "message" : action.slice(0, separator).trim().toLowerCase();
      actionPayload = separator < 0 ? action : action.slice(separator + 1).trim();
    }

    if (!["log", "save_log", "message", "reply"].includes(actionType)) {
      throw createValidationError("Action type is not supported");
    }
    if (typeof actionPayload !== "string" || !actionPayload.trim()) {
      throw createValidationError("Action payload is required");
    }
    if (["message", "reply"].includes(actionType) && triggerType !== "whatsapp_message") {
      throw createValidationError("Message delivery is only available for WhatsApp triggers");
    }

    req.validatedBody = {
      name,
      trigger,
      action,
      triggerType,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};

const validateAutomationId = (req, res, next) => {
  const automationId = req.params.id || req.params.automationId || "";
  if (!uuidPattern.test(automationId)) {
    return next(createValidationError("Invalid automation id"));
  }

  return next();
};

const validateWebhookSecretBody = (req, res, next) => {
  try {
    const value = req.body?.webhookSecret;

    if (value === null || value === undefined || value === "") {
      req.validatedBody = { webhookSecret: null };
      return next();
    }

    const webhookSecret = sanitizeString(value, "Webhook secret", 128);
    if (webhookSecret.length < 16) {
      throw createValidationError(
        "Webhook secret must be at least 16 characters",
      );
    }

    req.validatedBody = { webhookSecret };
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  sanitizeString,
  validateAuthBody,
  validateAutomationBody,
  validateAutomationId,
  validateWebhookSecretBody,
};
