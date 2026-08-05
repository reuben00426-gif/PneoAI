const PLANS = {
  free: {
    name: "Free",
    amount: 0,
    automationLimit: 3,
    aiEnabled: false,
    whatsappEnabled: false,
  },
  pro: {
    name: "Pro",
    amount: 500000,
    automationLimit: null,
    aiEnabled: true,
    whatsappEnabled: true,
  },
  enterprise: {
    name: "Enterprise",
    amount: 2500000,
    automationLimit: null,
    aiEnabled: true,
    whatsappEnabled: true,
  },
};

const PAID_PLANS = ["pro", "enterprise"];

const normalizePlan = (plan) => {
  const normalized = String(plan || "free")
    .trim()
    .toLowerCase();
  return PLANS[normalized] ? normalized : "free";
};

const isSubscriptionActive = (user) => {
  if (!user) return false;
  const plan = normalizePlan(user.plan);
  if (plan === "free") return true;
  if (user.subscriptionStatus !== "active") return false;
  if (!user.expiresAt) return true;
  return new Date(user.expiresAt).getTime() > Date.now();
};

const getEffectivePlan = (user) => {
  const plan = normalizePlan(user?.plan);
  if (plan === "free") return "free";
  return isSubscriptionActive(user) ? plan : "free";
};

const getPlanConfig = (userOrPlan) => {
  const plan =
    typeof userOrPlan === "string"
      ? normalizePlan(userOrPlan)
      : getEffectivePlan(userOrPlan);
  return { key: plan, ...PLANS[plan] };
};

const addMonths = (date, months) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
};

module.exports = {
  PLANS,
  PAID_PLANS,
  addMonths,
  getEffectivePlan,
  getPlanConfig,
  isSubscriptionActive,
  normalizePlan,
};
