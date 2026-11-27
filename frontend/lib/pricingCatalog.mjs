export const FALLBACK_PLAN_CATALOG = [
  {
    key: "BASIC",
    name: "Basic",
    prices: { NGN: 700000, USD: 700 },
    entitlements: ["training", "business_manager", "customers", "leads", "pipeline", "follow_ups", "orders_sales", "whatsapp", "approved_knowledge_answers", "ai_builder", "ai_assisted_replies", "basic_automations", "routine_workflows", "basic_reports", "usage_dashboard", "text_import", "document_import", "website_import"],
    unavailableEntitlements: ["text_import", "document_import", "website_import"],
    automationLimit: 10,
    limits: { knowledgeItems: 100, customers: 1000, monthlyAiTests: 100 },
    limitsStatus: "provisional",
    checkoutAvailable: false,
  },
  {
    key: "PLUS",
    name: "Plus",
    prices: { NGN: 2000000, USD: 2000 },
    entitlements: ["training", "business_manager", "customers", "leads", "pipeline", "follow_ups", "orders_sales", "whatsapp", "approved_knowledge_answers", "ai_builder", "ai_assisted_replies", "basic_automations", "routine_workflows", "basic_reports", "usage_dashboard", "text_import", "document_import", "website_import", "voice_training", "richer_knowledge", "advanced_automations", "advanced_lead_handling", "escalation_controls", "deeper_reporting", "expanded_testing", "advanced_controls"],
    unavailableEntitlements: ["text_import", "document_import", "website_import", "voice_training", "richer_knowledge", "advanced_automations", "advanced_lead_handling", "escalation_controls", "deeper_reporting", "expanded_testing", "advanced_controls"],
    automationLimit: 50,
    limits: { knowledgeItems: 500, customers: 5000, monthlyAiTests: 500 },
    limitsStatus: "provisional",
    checkoutAvailable: false,
  },
];

export function formatPlanPrice(prices) {
  if (!prices || !Number.isFinite(prices.NGN) || !Number.isFinite(prices.USD)) {
    return "Price unavailable";
  }
  const naira = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(prices.NGN / 100);
  return `₦${naira}/month or $${(prices.USD / 100).toFixed(0)}/month`;
}

export function isCheckoutActionAvailable(plan, user) {
  return Boolean(user && plan?.checkoutAvailable === true);
}

export function mergePublicCatalog(serverPlans) {
  return FALLBACK_PLAN_CATALOG.map((fallback) => {
    const serverPlan = Array.isArray(serverPlans)
      ? serverPlans.find((item) => item?.key === fallback.key)
      : null;
    return serverPlan ? {
      ...fallback,
      ...serverPlan,
      prices: { ...fallback.prices, ...(serverPlan.prices || {}) },
      limits: { ...fallback.limits, ...(serverPlan.limits || {}) },
      entitlements: Array.isArray(serverPlan.entitlements) ? serverPlan.entitlements : fallback.entitlements,
      unavailableEntitlements: Array.isArray(serverPlan.unavailableEntitlements)
        ? serverPlan.unavailableEntitlements
        : fallback.unavailableEntitlements,
    } : fallback;
  });
}
