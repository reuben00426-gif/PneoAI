const prisma = require("../prismaClient");
const {
  getEffectivePlan,
  getPlanConfig,
} = require("../services/subscription");

const createSubscriptionError = (message, statusCode = 403) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const requireActivePaidSubscription = (featureName) => (req, res, next) => {
  try {
    if (getEffectivePlan(req.user)) {
      return next();
    }

    throw createSubscriptionError(
      `${featureName} requires an active Basic or Plus subscription.`,
    );
  } catch (error) {
    return next(error);
  }
};

const enforceAutomationCreationLimit = async (req, res, next) => {
  try {
    const plan = getPlanConfig(req.user);
    if (!plan.key) {
      throw createSubscriptionError("Creating automations requires an active Basic or Plus subscription.");
    }
    const triggerType = req.validatedBody?.triggerType || "manual";

    if (triggerType === "whatsapp_message" && !plan.whatsappEnabled) {
      throw createSubscriptionError(
        "WhatsApp automations require a plan with WhatsApp access.",
      );
    }

    if (plan.automationLimit !== null) {
      const count = await prisma.automation.count({
        where: { userId: req.user.id },
      });

      if (count >= plan.automationLimit) {
        throw createSubscriptionError(
          `${plan.name} plan is limited to ${plan.automationLimit} automations. Upgrade to create more.`,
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
    if (!plan.key) {
      throw createSubscriptionError("Running automations requires an active Basic or Plus subscription.");
    }
    const triggerType = String(req.automation?.triggerType || "").toLowerCase();

    if (
      ["whatsapp_message", "whatsapp"].includes(triggerType) &&
      !plan.whatsappEnabled
    ) {
      throw createSubscriptionError(
        "Running WhatsApp automations requires a plan with WhatsApp access.",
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
