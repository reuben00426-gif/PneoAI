const express = require("express");
const router = express.Router();

const prisma = require("../prismaClient");
const {
  generateAutomationDraft,
  validateAutomationDraft,
} = require("../services/aiAutomationGenerator");
const auth = require("../middleware/auth");
const { aiLimiter } = require("../middleware/rateLimiter");
const {
  enforceAutomationCreationLimit,
  requireActivePaidSubscription,
} = require("../middleware/subscription");

// =============================
// Generate Automation
// =============================
router.post("/generate-automation", auth, requireActivePaidSubscription("AI Automation Builder"), aiLimiter, async (req, res) => {
  try {
    const text = req.body?.text;

    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        error: "Automation description is required.",
      });
    }

    const { automation, mode } = await generateAutomationDraft(text);

    if (
      !automation ||
      !automation.name ||
      !automation.trigger ||
      !automation.action
    ) {
      return res.status(400).json({
        error: "AI returned an invalid automation.",
      });
    }

    return res.json({
      success: true,
      mode,
      preview: automation,
    });
  } catch (err) {
    console.error("AI generation failed:", { code: err.code || err.name || "provider_error" });

    const statusCode = err.statusCode === 400 ? 400 : 502;
    return res.status(statusCode).json({
      error: "AI generation failed. Please try again later.",
    });
  }
});

// =============================
// Save Automation
// =============================
const validateAiAutomation = (req, res, next) => {
  try {
    req.validatedBody = validateAutomationDraft(req.body?.automation);
    return next();
  } catch (_) {
    return res.status(400).json({ error: "Automation is invalid. Review the preview and try again." });
  }
};

router.post("/save-automation", auth, requireActivePaidSubscription("AI Automation Builder"), validateAiAutomation, enforceAutomationCreationLimit, async (req, res) => {
  try {
    const savedAutomation = await prisma.automation.create({
      data: {
        ...req.validatedBody,
        userId: req.user.id,
      },
    });

    return res.json({
      success: true,
      automation: savedAutomation,
    });
  } catch (err) {
    console.error("AI automation save failed:", { code: err.code || err.name || "request_error" });

    return res.status(500).json({
      error: "Could not save the automation. Please try again.",
    });
  }
});

module.exports = router;
