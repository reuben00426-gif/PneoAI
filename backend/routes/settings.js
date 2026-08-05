const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const authMiddleware = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const { sanitizeString } = require("../middleware/validation");

const router = express.Router();
const envPath = path.resolve(__dirname, "../../.env");

const managedKeys = [
  "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_ACCESS_TOKEN",
];

const setEnvValues = async (values) => {
  let content = "";
  try {
    content = await fs.readFile(envPath, "utf8");
  } catch (error) {
    content = "";
  }

  const lines = content.split(/\r?\n/).filter((line) => line.length > 0);
  const updatedKeys = new Set();
  const nextLines = lines.map((line) => {
    const [key] = line.split("=");
    if (!Object.prototype.hasOwnProperty.call(values, key)) {
      return line;
    }

    updatedKeys.add(key);
    return `${key}=${values[key]}`;
  });

  for (const key of managedKeys) {
    if (
      Object.prototype.hasOwnProperty.call(values, key) &&
      !updatedKeys.has(key)
    ) {
      nextLines.push(`${key}=${values[key]}`);
    }
  }

  await fs.writeFile(envPath, `${nextLines.join("\n")}\n`, "utf8");
};

router.get(
  "/whatsapp",
  authMiddleware,
  asyncHandler(async (req, res) => {
    res.json({
      webhookUrl: `${process.env.PUBLIC_BACKEND_URL || "https://your-domain.com"}/whatsapp/webhook`,
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      accessTokenConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    });
  }),
);

router.put(
  "/whatsapp",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const verifyToken = sanitizeString(
      req.body?.verifyToken,
      "Verification token",
      128,
    );
    const phoneNumberId = sanitizeString(
      req.body?.phoneNumberId,
      "Phone number ID",
      128,
    );
    const accessToken =
      typeof req.body?.accessToken === "string"
        ? req.body.accessToken.trim()
        : "";

    const updates = {
      WHATSAPP_VERIFY_TOKEN: verifyToken,
      WHATSAPP_PHONE_NUMBER_ID: phoneNumberId,
    };

    process.env.WHATSAPP_VERIFY_TOKEN = verifyToken;
    process.env.WHATSAPP_PHONE_NUMBER_ID = phoneNumberId;

    if (accessToken) {
      updates.WHATSAPP_ACCESS_TOKEN = accessToken;
      process.env.WHATSAPP_ACCESS_TOKEN = accessToken;
    }

    await setEnvValues(updates);

    res.json({
      success: true,
      verifyToken,
      phoneNumberId,
      accessTokenConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    });
  }),
);

module.exports = router;
