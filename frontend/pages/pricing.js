import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Layout from "../components/Layout";
import { useAuth } from "../lib/useAuth";
import { API_BASE_URL, readApiResponse } from "../lib/api";
import {
  getEffectivePlan,
  getSubscriptionStatusLabel,
} from "../lib/subscriptionDisplay";
import {
  FALLBACK_PLAN_CATALOG,
  formatPlanPrice,
  isCheckoutActionAvailable,
  mergePublicCatalog,
} from "../lib/pricingCatalog.mjs";

const entitlementLabels = {
  training: "Training Center",
  text_import: "Text imports",
  document_import: "Document imports",
  website_import: "Website imports",
  business_manager: "Business Manager",
  customers: "Customer management",
  leads: "Lead management",
  pipeline: "Lead pipeline",
  follow_ups: "Follow-ups",
  orders_sales: "Orders and sales",
  whatsapp: "WhatsApp messaging",
  approved_knowledge_answers: "Answers grounded in approved knowledge",
  ai_builder: "Automation builder",
  ai_assisted_replies: "AI-assisted WhatsApp replies",
  basic_automations: "Basic automations",
  routine_workflows: "Routine workflows",
  basic_reports: "Basic reports",
  usage_dashboard: "Usage dashboard",
  voice_training: "Voice-based training",
  richer_knowledge: "Richer knowledge capabilities",
  advanced_automations: "Advanced multi-step automations",
  advanced_lead_handling: "Advanced lead handling",
  escalation_controls: "Escalation controls",
  deeper_reporting: "Deeper reporting",
  expanded_testing: "Expanded testing",
  advanced_controls: "Advanced controls",
};

export default function PricingPage() {
  const router = useRouter();
  const { token, user, logout, refreshUser, loading: authLoading } = useAuth();
  const [catalog, setCatalog] = useState(FALLBACK_PLAN_CATALOG);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [workingPlan, setWorkingPlan] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/payments/plans`)
      .then((response) => readApiResponse(response, "Could not load plan prices."))
      .then((data) => {
        if (active && Array.isArray(data.plans)) {
          setCatalog(mergePublicCatalog(data.plans));
          setCatalogUnavailable(false);
        }
      })
      .catch(() => {
        if (active) setCatalogUnavailable(true);
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const reference = router.query.reference;
    if (!token || !reference) return;
    let active = true;
    const verifyPayment = async () => {
      setWorkingPlan("verify");
      setError("");
      setMessage("");
      try {
        const response = await fetch(
          `${API_BASE_URL}/payments/verify?reference=${encodeURIComponent(reference)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const data = await readApiResponse(response, "Payment verification failed.");
        if (!active) return;
        await refreshUser(token);
        setMessage("Payment verified. Your subscription is active.");
        router.replace("/dashboard");
      } catch (err) {
        if (active) setError(err.message || "Payment verification failed.");
      } finally {
        if (active) setWorkingPlan("");
      }
    };
    verifyPayment();
    return () => { active = false; };
  }, [router, router.query.reference, refreshUser, token]);

  const handleLogout = () => {
    logout();
  };

  const startCheckout = async (plan) => {
    if (!token || workingPlan) return;
    const selectedPlan = catalog.find((item) => item.key === plan);
    if (!isCheckoutActionAvailable(selectedPlan, user)) {
      setError("Checkout is not currently configured for this plan.");
      return;
    }

    setWorkingPlan(plan);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_BASE_URL}/payments/initialize`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan }),
      });
      const data = await readApiResponse(response, "Could not start checkout.");
      if (!data.authorization_url) throw new Error("Checkout URL was not returned.");
      window.location.href = data.authorization_url;
    } catch (err) {
      setError(err.message || "Could not start checkout.");
      setWorkingPlan("");
    }
  };

  return (
    <Layout user={user} onLogout={user ? handleLogout : undefined} publicPage>
      <section>
        <h1 className="pf-page-heading">Plans</h1>
        <p className="pf-page-description">Compare the two PneoFlow plans and what is currently available.</p>
        {user && <p>Current plan: <strong>{getEffectivePlan(user) || "No active plan"}</strong> · Subscription status: <strong>{getSubscriptionStatusLabel(user)}</strong></p>}
        {token && !user && !authLoading && <p role="status">Your account details are temporarily unavailable. You can still browse plans.</p>}
        {catalogUnavailable && <p role="status">Live plan details are temporarily unavailable. Showing the published Basic and Plus prices and availability notes.</p>}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "1.25rem" }}>
          {FALLBACK_PLAN_CATALOG.map((fallbackPlan) => {
            const plan = catalog.find((item) => item.key === fallbackPlan.key) || fallbackPlan;
            const isCurrent = getEffectivePlan(user) === plan.key;
            const checkoutAvailable = isCheckoutActionAvailable(plan, user);
            return <article key={plan.key} style={{ background: "white", border: isCurrent ? "2px solid #27ae60" : "1px solid #dfe6e9", borderRadius: 12, padding: "1.5rem" }}>
              <h2>{plan.name}</h2>
              <p style={{ fontSize: "1.55rem", fontWeight: 750 }}>{formatPlanPrice(plan.prices)}</p>
              <p>{plan.key === "BASIC" ? "Core business training, customer management and routine workflows." : "Everything in Basic, with expanded training and workflow capabilities."}</p>
              <ul>{(plan.entitlements || fallbackPlan.entitlements).map((entitlement) => <li key={entitlement}>
                {entitlementLabels[entitlement] || entitlement}
                {plan.unavailableEntitlements?.includes(entitlement) ? " — not available in this build" : ""}
              </li>)}</ul>
              <p style={{ color: "#607086", fontSize: ".88rem" }}>
                Current provisional caps: {plan.automationLimit} automations, {plan.limits?.knowledgeItems ?? "unavailable"} knowledge items, {plan.limits?.customers ?? "unavailable"} customers, and {plan.limits?.monthlyAiTests ?? "unavailable"} AI knowledge tests per month. Execution, storage and WhatsApp message caps are not defined. These figures are provisional, not final commercial commitments.
              </p>
              <p style={{ color: "#8a5700", fontSize: ".88rem" }}>Checkout remains unavailable pending verification. USD amounts are display prices; checkout is not configured for USD.</p>
              <p style={{ color: "#607086", fontSize: ".88rem" }}>AI Builder uses template previews when no AI provider is configured. WhatsApp delivery requires a verified provider setup.</p>
              <button type="button" onClick={() => startCheckout(plan.key)} disabled={isCurrent || !checkoutAvailable || Boolean(workingPlan)}>
                {isCurrent ? "Current plan" : workingPlan === plan.key ? "Starting…" : "Checkout unavailable"}
              </button>
              {!user && <p>Want to manage a subscription? <Link href="/login">Sign in</Link> or <Link href="/register">create an account</Link>.</p>}
            </article>;
          })}
        </div>
      </section>
    </Layout>
  );
}
