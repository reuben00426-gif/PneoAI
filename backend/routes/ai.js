const express = require("express");
const router = express.Router();

const prisma = require("../prismaClient");
const { createAutomationFromPrompt } = require("../services/ai/aiProvider");
const auth = require("../middleware/auth");

// =============================
// Generate Automation
// =============================
router.post("/generate-automation", auth, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({
        error: "Automation description is required.",
      });
    }

    const automation = await createAutomationFromPrompt(text);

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
      preview: automation,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: err.message,
    });
  }
});

// =============================
// Save Automation
// =============================
router.post("/save-automation", auth, async (req, res) => {
  try {
    const { automation } = req.body;

    if (!automation) {
      return res.status(400).json({
        error: "Automation data is missing.",
      });
    }

    const { name, trigger, action } = automation;

    if (!name || !trigger || !action) {
      return res.status(400).json({
        error: "Automation is incomplete.",
      });
    }

    const savedAutomation = await prisma.automation.create({
  data: {
    userId: req.user.id,
    name,
    trigger,
    triggerType: "whatsapp_message",
    action,
  },
});

    return res.json({
      success: true,
      automation: savedAutomation,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: err.message,
    });
  }
});

module.exports = router;