const express = require("express");
const authMiddleware = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const prisma = require("../prismaClient");
const {
  PAID_PLANS,
  PLANS,
  addMonths,
  normalizePlan,
} = require("../services/subscription");

const router = express.Router();

const PAYSTACK_BASE_URL = "https://api.paystack.co";

const createPaymentError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getPaystackSecretKey = () => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw createPaymentError("Paystack is not configured.", 503);
  }
  return secretKey;
};

const getFrontendUrl = () =>
  process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:3000";

router.post(
  "/initialize",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const plan = normalizePlan(req.body?.plan);

    if (!PAID_PLANS.includes(plan)) {
      throw createPaymentError("Choose a paid plan to upgrade.");
    }

    const planConfig = PLANS[plan];
    const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getPaystackSecretKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: req.user.email,
        amount: planConfig.amount,
        callback_url: `${getFrontendUrl()}/pricing`,
        metadata: {
          userId: req.user.id,
          plan,
        },
      }),
    });

    const data = await response.json().catch(() => ({}));
    console.log("Paystack initialize backend response:", {
      ok: response.ok,
      status: response.status,
      paystackStatus: data.status,
      message: data.message,
      reference: data.data?.reference,
    });

    if (!response.ok || !data.status) {
      throw createPaymentError(
        data.message || "Could not initialize payment.",
        response.status >= 500 ? 502 : 400,
      );
    }

    const authorizationUrl = data.data?.authorization_url;
    const reference = data.data?.reference;

    console.log("Paystack authorization_url before returning:", authorizationUrl);

    if (!authorizationUrl || !reference) {
      throw createPaymentError("Paystack did not return a checkout URL.", 502);
    }

    return res.json({
      success: true,
      authorization_url: authorizationUrl,
      reference,
    });
  }),
);

router.get(
  "/verify",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const reference = String(req.query.reference || "").trim();
    if (!reference) {
      throw createPaymentError("Payment reference is required.");
    }

    const response = await fetch(
      `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${getPaystackSecretKey()}`,
        },
      },
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.status) {
      throw createPaymentError(
        data.message || "Could not verify payment.",
        response.status >= 500 ? 502 : 400,
      );
    }

    const transaction = data.data || {};
    const metadata = transaction.metadata || {};
    const plan = normalizePlan(metadata.plan);

    if (metadata.userId !== req.user.id) {
      throw createPaymentError("Payment does not belong to this user.", 403);
    }

    if (!PAID_PLANS.includes(plan) || transaction.status !== "success") {
      return res.status(400).json({
        error: "Payment was not successful.",
        status: transaction.status || "failed",
      });
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        plan,
        subscriptionStatus: "active",
        expiresAt: addMonths(new Date(), 1),
      },
      select: {
        id: true,
        email: true,
        plan: true,
        subscriptionStatus: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return res.json({
      success: true,
      status: transaction.status,
      plan,
      user,
    });
  }),
);

module.exports = router;
