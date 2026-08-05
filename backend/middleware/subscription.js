const prisma = require("../prismaClient");
const {
  getPlanConfig,
  isSubscriptionActive,
} = require("../services/subscription");

const createSubscriptionError = (message, statusCode = 403) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const requireActivePaidSubscription = (featureName) => (req, res, next) => {
  try {
    if (req.user?.plan !== "free" && isSubscriptionActive(req.user)) {
      return next();
    }

    throw createSubscriptionError(
      `${featureName} requires an active Pro or Enterprise subscription.`,
    );
  } catch (error) {
    return next(error);
  }
};

const enforceAutomationCreationLimit = async (req, res, next) => {
  try {
    const plan = getPlanConfig(req.user);
    const triggerType = req.validatedBody?.triggerType || "manual";

    if (triggerType === "whatsapp_message" && !plan.whatsappEnabled) {
      throw createSubscriptionError(
        "WhatsApp automations require an active Pro or Enterprise subscription.",
      );
    }

    if (plan.automationLimit !== null) {
      const count = await prisma.automation.count({
        where: { userId: req.user.id },
      });

      if (count >= plan.automationLimit) {
        throw createSubscriptionError(
          `Free plan is limited to ${plan.automationLimit} automations. Upgrade to create more.`,
        );
      }
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

const enforceAutomationRunAccess = (req, res, next) => {
  try {
    const plan = getPlanConfig(req.user);
    const triggerType = String(req.automation?.triggerType || "").toLowerCase();

    if (
      ["whatsapp_message", "whatsapp"].includes(triggerType) &&
      !plan.whatsappEnabled
    ) {
      throw createSubscriptionError(
        "Running WhatsApp automations requires an active Pro or Enterprise subscription.",
      );
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  enforceAutomationCreationLimit,
  enforceAutomationRunAccess,
  requireActivePaidSubscription,
};
