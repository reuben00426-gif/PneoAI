const crypto = require("crypto");

const createDeliveryError = (message, { statusCode, outcome = "unknown", retryable = false, cause } = {}) => {
  const error = new Error(message, cause ? { cause } : undefined);
  error.statusCode = statusCode;
  error.deliveryOutcome = outcome;
  error.retryable = retryable;
  return error;
};

// =========================
// CONFIG
// =========================
const getWhatsAppConfig = () => ({
  accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
  appSecret: process.env.WHATSAPP_APP_SECRET,
  graphApiVersion: process.env.WHATSAPP_GRAPH_API_VERSION || "v20.0",
});

// =========================
// VERIFY SIGNATURE
// =========================
const verifySignature = (req) => {
  const { appSecret } = getWhatsAppConfig();
  if (!appSecret) return false;

  const signature = req.headers["x-hub-signature-256"];
  if (!signature || !req.rawBody) return false;

  const expectedSignature = `sha256=${crypto
    .createHmac("sha256", appSecret)
    .update(req.rawBody)
    .digest("hex")}`;

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature),
    );
  } catch (err) {
    console.error("Signature verification error:", err.message);
    return false;
  }
};

// =========================
// EXTRACT MESSAGES
// =========================
const extractIncomingMessages = (payload) => {
  const messages = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    for (const change of changes) {
      const value = change?.value || {};
      const incoming = Array.isArray(value.messages) ? value.messages : [];

      for (const message of incoming) {
        const text = message?.text?.body;

        if (message?.type !== "text") continue;
        if (!text || typeof text !== "string") continue;

        messages.push({
          sender: message.from,
          text,
          timestamp: message.timestamp
            ? new Date(Number(message.timestamp) * 1000).toISOString()
            : new Date().toISOString(),
          messageId: message.id,

          // IMPORTANT FIX:
          // fallback from webhook OR config
          phoneNumberId:
            value?.metadata?.phone_number_id ||
            process.env.WHATSAPP_PHONE_NUMBER_ID,
        });
      }
    }
  }

  return messages;
};

// =========================
// SEND MESSAGE
// =========================
const sendWhatsAppMessage = async (
  to,
  message,
  overridePhoneNumberId = null,
) => {
  const { accessToken, phoneNumberId, graphApiVersion } = getWhatsAppConfig();

  const finalPhoneNumberId = overridePhoneNumberId || phoneNumberId;

  if (!accessToken || !finalPhoneNumberId) {
    console.error("WhatsApp config missing:", {
      accessToken: !!accessToken,
      phoneNumberId: !!finalPhoneNumberId,
    });

    const error = new Error("WhatsApp credentials missing");
    error.statusCode = 503;
    throw error;
  }

  const url = `https://graph.facebook.com/${graphApiVersion}/${finalPhoneNumberId}/messages`;

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: {
      body: message,
    },
  };

  // Avoid logging recipient phone numbers, message contents or account identifiers.

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));

  // Provider responses may contain customer identifiers; do not log them.

  if (!response.ok) {
    // A provider rejection is safe to retry only when the response clearly
    // says it did not accept the request. A timeout or server error is
    // ambiguous: Meta may have accepted the message before the response was lost.
    const retryableRejection = response.status === 429;
    const definiteRejection = response.status >= 400 && response.status < 500 && response.status !== 408;
    throw createDeliveryError("WhatsApp message delivery was not confirmed", {
      statusCode: response.status,
      outcome: definiteRejection ? "rejected" : "unknown",
      retryable: retryableRejection,
    });
  }

  if (!data?.messages?.[0]?.id) {
    throw createDeliveryError("WhatsApp provider response did not confirm a message identifier");
  }

  return {
    success: true,
    data,
  };
};

module.exports = {
  extractIncomingMessages,
  getWhatsAppConfig,
  createDeliveryError,
  sendWhatsAppMessage,
  verifySignature,
};
