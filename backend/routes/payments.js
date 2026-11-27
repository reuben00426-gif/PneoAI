const express = require("express");
const authMiddleware = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const prisma = require("../prismaClient");
const {
  PAID_PLANS,
  PLANS,
  addMonths,
  getPublicPlanCatalog,
  normalizePlan,
} = require("../services/subscription");
const {
  validatePaystackAmountAndCurrency,
} = require("../services/paystackVerification");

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

const getFrontendUrl = () => {
  const candidate = process.env.FRONTEND_URL ||
    (process.env.NODE_ENV === "production" ? "" : process.env.CLIENT_URL || "http://localhost:3000");
  try {
    const url = new URL(candidate);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return "";
    return url.origin;
  } catch (_) {
    return "";
  }
};

const isPaystackCheckoutConfigured = () => Boolean(
  process.env.PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT === "true" &&
  process.env.PAYSTACK_SECRET_KEY &&
  getFrontendUrl(),
);

router.get("/plans", (_req, res) => {
  return res.json({
    plans: getPublicPlanCatalog({
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY && getFrontendUrl()),
      checkoutEnabled: process.env.PNEOFLOW_ENABLE_PAYSTACK_CHECKOUT === "true",
    }),
  });
});

router.post(
  "/initialize",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const plan = normalizePlan(req.body?.plan);

    if (!PAID_PLANS.includes(plan)) {
      throw createPaymentError("Choose a paid plan to upgrade.");
    }

    if (!isPaystackCheckoutConfigured()) {
      throw createPaymentError("Basic and Plus checkout is not enabled yet.", 503);
    }

    if (!getFrontendUrl()) {
      throw createPaymentError("Production checkout callback URL is not configured.", 503);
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
        amount: planConfig.prices.NGN,
        callback_url: `${getFrontendUrl()}/pricing`,
        metadata: {
          userId: req.user.id,
          plan,
        },
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.status) {
      throw createPaymentError(
        "Could not initialize payment with the provider.",
        response.status >= 500 ? 502 : 400,
      );
    }

    const authorizationUrl = data.data?.authorization_url;
    const reference = data.data?.reference;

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
        "Could not verify payment with the provider.",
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

    if (transaction.reference !== reference) {
      throw createPaymentError("Payment reference did not match.", 400);
    }

    validatePaystackAmountAndCurrency(transaction, PLANS[plan].prices.NGN);

    const paidAt = new Date(transaction.paid_at);
    if (!transaction.paid_at || !Number.isFinite(paidAt.getTime())) {
      throw createPaymentError("Verified payment timestamp was missing.", 502);
    }

    let user;
    try {
      user = await prisma.$transaction(async (tx) => {
        await tx.payment.create({
          data: {
            provider: "paystack",
            reference,
            userId: req.user.id,
            plan,
            amount: Number(transaction.amount),
            currency: transaction.currency || null,
          },
        });

        return tx.user.update({
          where: { id: req.user.id },
          data: {
            plan,
            subscriptionStatus: "active",
            expiresAt: addMonths(paidAt, 1),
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
      });
    } catch (error) {
      if (error.code === "P2002") {
        throw createPaymentError("This payment has already been applied.", 409);
      }
      throw error;
    }

    return res.json({
      success: true,
      status: transaction.status,
      plan,
      user,
    });
  }),
);

module.exports = router;
