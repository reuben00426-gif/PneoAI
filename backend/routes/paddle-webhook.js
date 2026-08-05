const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

/**
 * POST /paddle/webhook
 * ⚠️ CRITICAL: This is the source of truth for subscription updates
 * Paddle sends webhook events when subscription status changes
 * Database updates happen ONLY through this webhook, never from frontend
 */
router.post("/webhook", async (req, res) => {
  try {
    const event = req.body;

    if (!event.event_type) {
      console.warn("⚠️ Paddle webhook received without event_type");
      return res.status(400).send("Invalid webhook payload");
    }

    console.log("🔔 PADDLE WEBHOOK EVENT:", event.event_type);
    console.log("📋 Webhook data:", JSON.stringify(event, null, 2));

    const eventType = event.event_type;

    /**
     * =================================
     * SUBSCRIPTION CREATED OR UPDATED
     * =================================
     */
    if (
      eventType === "subscription.created" ||
      eventType === "subscription.updated"
    ) {
      const customerEmail = event.data?.customer?.email;
      const priceId = event.data?.items?.[0]?.price?.id;
      const nextBilledAt = event.data?.next_billed_at;

      if (!customerEmail) {
        console.error("❌ Webhook missing customer email");
        return res.status(400).send("Missing customer email");
      }

      // Determine plan from price ID
      let plan = "free";
      if (priceId === process.env.PADDLE_PRICE_ID) {
        plan = "pro";
      }

      console.log(`✅ Upgrading ${customerEmail} to ${plan} plan`);

      // Update user subscription in database
      const updatedUser = await prisma.user.update({
        where: { email: customerEmail },
        data: {
          plan,
          subscriptionStatus: "active",
          expiresAt: nextBilledAt ? new Date(nextBilledAt) : null,
        },
      });

      console.log(`✅ Database updated for ${customerEmail}:`, {
        plan: updatedUser.plan,
        subscriptionStatus: updatedUser.subscriptionStatus,
        expiresAt: updatedUser.expiresAt,
      });

      return res.status(200).send("ok");
    }

    /**
     * =================================
     * SUBSCRIPTION CANCELED
     * =================================
     */
    if (eventType === "subscription.canceled") {
      const customerEmail = event.data?.customer?.email;

      if (!customerEmail) {
        console.error("❌ Webhook missing customer email");
        return res.status(400).send("Missing customer email");
      }

      console.log(`⛔ Canceling subscription for ${customerEmail}`);

      // Downgrade user to free plan
      const updatedUser = await prisma.user.update({
        where: { email: customerEmail },
        data: {
          plan: "free",
          subscriptionStatus: "inactive",
          expiresAt: null,
        },
      });

      console.log(`✅ Database updated for ${customerEmail}:`, {
        plan: updatedUser.plan,
        subscriptionStatus: updatedUser.subscriptionStatus,
      });

      return res.status(200).send("ok");
    }

    /**
     * =================================
     * SUBSCRIPTION PAUSED
     * =================================
     */
    if (eventType === "subscription.paused") {
      const customerEmail = event.data?.customer?.email;

      if (!customerEmail) {
        console.error("❌ Webhook missing customer email");
        return res.status(400).send("Missing customer email");
      }

      console.log(`⏸️ Pausing subscription for ${customerEmail}`);

      const updatedUser = await prisma.user.update({
        where: { email: customerEmail },
        data: {
          subscriptionStatus: "paused",
        },
      });

      console.log(`✅ Database updated for ${customerEmail}: paused`);

      return res.status(200).send("ok");
    }

    /**
     * =================================
     * SUBSCRIPTION RESUMED
     * =================================
     */
    if (eventType === "subscription.resumed") {
      const customerEmail = event.data?.customer?.email;

      if (!customerEmail) {
        console.error("❌ Webhook missing customer email");
        return res.status(400).send("Missing customer email");
      }

      console.log(`▶️ Resuming subscription for ${customerEmail}`);

      const updatedUser = await prisma.user.update({
        where: { email: customerEmail },
        data: {
          subscriptionStatus: "active",
        },
      });

      console.log(`✅ Database updated for ${customerEmail}: resumed`);

      return res.status(200).send("ok");
    }

    /**
     * =================================
     * UNKNOWN EVENT TYPE
     * =================================
     * Still return 200 so Paddle doesn't retry
     */
    console.log(`ℹ️ Ignoring Paddle event type: ${eventType}`);
    return res.status(200).send("ok");
  } catch (err) {
    console.error("❌ Paddle webhook error:", err);
    console.error("Error stack:", err.stack);

    // Return 500 so Paddle retries this webhook
    return res.status(500).send("error");
  }
});

module.exports = router;
