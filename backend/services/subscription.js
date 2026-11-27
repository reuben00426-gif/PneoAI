// Authoritative paid plan catalogue. Numerical quotas are retained from the
// existing implementation but remain provisional until product approval.
const BASIC_ENTITLEMENTS = [
  "training",
  "text_import",
  "document_import",
  "website_import",
  "business_manager",
  "customers",
  "leads",
  "pipeline",
  "follow_ups",
  "orders_sales",
  "whatsapp",
  "approved_knowledge_answers",
  "ai_builder",
  "ai_assisted_replies",
  "basic_automations",
  "routine_workflows",
  "basic_reports",
  "usage_dashboard",
];

const PLANS = {
  BASIC: {
    name: "Basic",
    prices: { NGN: 700000, USD: 700 },
    automationLimit: 10,
    aiEnabled: true,
    whatsappEnabled: true,
    entitlements: BASIC_ENTITLEMENTS,
    unavailableEntitlements: ["text_import", "document_import", "website_import"],
    limits: { knowledgeItems: 100, customers: 1000, monthlyAiTests: 100 },
    limitsStatus: "provisional",
  },
  PLUS: {
    name: "Plus",
    prices: { NGN: 2000000, USD: 2000 },
    automationLimit: 50,
    aiEnabled: true,
    whatsappEnabled: true,
    entitlements: [
      ...BASIC_ENTITLEMENTS,
      "voice_training",
      "richer_knowledge",
      "advanced_automations",
      "advanced_lead_handling",
      "escalation_controls",
      "deeper_reporting",
      "expanded_testing",
      "advanced_controls",
    ],
    unavailableEntitlements: [
      "document_import",
      "website_import",
      "text_import",
      "voice_training",
      "richer_knowledge",
      "advanced_automations",
      "advanced_lead_handling",
      "escalation_controls",
      "deeper_reporting",
      "expanded_testing",
      "advanced_controls",
    ],
    limits: { knowledgeItems: 500, customers: 5000, monthlyAiTests: 500 },
    limitsStatus: "provisional",
  },
};

const PAID_PLANS = Object.freeze(["BASIC", "PLUS"]);
const NO_ACTIVE_PLAN = Object.freeze({
  key: null,
  name: "No active plan",
  prices: {},
  automationLimit: 0,
  aiEnabled: false,
  whatsappEnabled: false,
  entitlements: [],
  limits: {},
});

// Legacy Free/Pro/Enterprise identifiers remain in historical user/payment
// rows but are not aliases for either current plan.
const normalizePlan = (plan) => {
  if (typeof plan !== "string") return null;
  const normalized = plan.trim().toUpperCase();
  return Object.hasOwn(PLANS, normalized) ? normalized : null;
};

const isSubscriptionActive = (user) => {
  const plan = normalizePlan(user?.plan);
  if (!user || !plan || user.subscriptionStatus !== "active" || !user.expiresAt) return false;
  const expiration = new Date(user.expiresAt).getTime();
  return Number.isFinite(expiration) && expiration > Date.now();
};

const getEffectivePlan = (user) => isSubscriptionActive(user) ? normalizePlan(user.plan) : null;

const getPlanConfig = (userOrPlan) => {
  const plan = typeof userOrPlan === "string"
    ? normalizePlan(userOrPlan)
    : getEffectivePlan(userOrPlan);
  return plan ? { key: plan, ...PLANS[plan] } : NO_ACTIVE_PLAN;
};

const getPublicPlanCatalog = ({ paystackConfigured = false, checkoutEnabled = false } = {}) =>
  PAID_PLANS.map((key) => {
    const plan = PLANS[key];
    const checkoutAvailable = checkoutEnabled && paystackConfigured;
    return {
      key,
      name: plan.name,
      prices: plan.prices,
      automationLimit: plan.automationLimit,
      limits: plan.limits,
      limitsStatus: plan.limitsStatus,
      entitlements: plan.entitlements,
      unavailableEntitlements: plan.unavailableEntitlements,
      checkoutAvailable,
      checkoutCurrencies: checkoutAvailable ? ["NGN"] : [],
    };
  });

const hasEntitlement = (user, entitlement) =>
  getPlanConfig(user).entitlements.includes(entitlement);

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
  getPublicPlanCatalog,
  isSubscriptionActive,
  normalizePlan,
  hasEntitlement,
};
