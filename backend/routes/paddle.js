const express = require("express");
const authMiddleware = require("../middleware/auth");
const router = express.Router();

/**
 * POST /paddle/checkout
 * Generate Paddle checkout URL for user subscription upgrade
 * Returns checkout URL for frontend redirect
 * ⚠️ Authentication required (Bearer token)
 */
router.post("/checkout", authMiddleware, async (req, res) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (user.plan === "pro" && user.subscriptionStatus === "active") {
      return res.status(400).json({ error: "Already on Pro plan" });
    }

    const priceId = process.env.PADDLE_PRICE_ID;

    if (!priceId) {
      console.error("PADDLE_PRICE_ID not configured");
      return res.status(500).json({ error: "Payment system not configured" });
    }

    // Paddle Checkout URL format
    const checkoutUrl = `https://checkout.paddle.com/checkout/custom?prices=${priceId}&customer_email=${encodeURIComponent(user.email)}`;

    console.log("✅ Paddle checkout URL generated for:", user.email);

    return res.json({
      success: true,
      url: checkoutUrl,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("❌ Paddle checkout error:", err.message);
    return res.status(500).json({ error: "Checkout failed" });
  }
});

module.exports = router;
