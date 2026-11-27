const KNOWN_PLANS = new Set(["BASIC", "PLUS"]);

export const getEffectivePlan = (user) => {
  const plan = String(user?.plan || "")
    .trim()
    .toUpperCase();

  if (!KNOWN_PLANS.has(plan)) {
    return null;
  }

  if (String(user?.subscriptionStatus || "").toLowerCase() !== "active") {
    return null;
  }

  if (!user?.expiresAt || !(new Date(user.expiresAt).getTime() > Date.now())) {
    return null;
  }

  return plan;
};

export const getSubscriptionStatusLabel = (user) => {
  if (!user) return "inactive";

  const plan = String(user.plan || "")
    .trim()
    .toUpperCase();
  const status = String(user.subscriptionStatus || "inactive").toLowerCase();

  if (!KNOWN_PLANS.has(plan)) return "no active plan";
  if (status !== "active" || !user.expiresAt) return "inactive";
  if (!(new Date(user.expiresAt).getTime() > Date.now())) {
    return "expired";
  }

  return status;
};
