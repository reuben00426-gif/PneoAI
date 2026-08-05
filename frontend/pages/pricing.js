import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import { readApiResponse } from "../lib/api";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const plans = [
  {
    key: "free",
    name: "Free",
    price: "NGN 0",
    summary: "For testing core automation workflows.",
    features: ["3 automations", "Manual and webhook automations", "Basic logs"],
  },
  {
    key: "pro",
    name: "Pro",
    price: "NGN 5,000",
    summary: "For active teams using AI and WhatsApp.",
    features: [
      "Unlimited automations",
      "AI Automation Builder",
      "WhatsApp triggers",
    ],
  },
  {
    key: "enterprise",
    name: "Enterprise",
    price: "NGN 25,000",
    summary: "For larger operations with full access.",
    features: ["Everything in Pro", "Higher usage room", "Priority setup"],
  },
];

export default function PricingPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workingPlan, setWorkingPlan] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("paystack"); // "paystack" or "paddle"

  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  useEffect(() => {
    if (!token) {
      router.replace("/login");
      return;
    }

    const fetchUser = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await readApiResponse(response, "Unauthorized.");
        setUser(data.user);
      } catch (err) {
        localStorage.removeItem("token");
        router.replace("/login");
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [router, token]);

  useEffect(() => {
    const reference = router.query.reference;
    if (!token || !reference) return;

    const verifyPayment = async () => {
      setWorkingPlan("verify");
      setError("");
      setMessage("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/payments/verify?reference=${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        const data = await readApiResponse(
          response,
          "Payment verification failed.",
        );
        setUser(data.user);
        setMessage("Payment verified. Your subscription is active.");
        router.replace("/dashboard");
      } catch (err) {
        setError(err.message || "Payment verification failed.");
      } finally {
        setWorkingPlan("");
      }
    };

    verifyPayment();
  }, [router, router.query.reference, token]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const startCheckout = async (plan) => {
    if (plan === "free" || workingPlan) return;

    setWorkingPlan(plan);
    setError("");
    setMessage("");

    try {
      if (paymentMethod === "paddle") {
        // Paddle checkout flow
        const response = await fetch(`${API_BASE_URL}/paddle/checkout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        const data = await readApiResponse(
          response,
          "Could not start Paddle checkout.",
        );
        const checkoutUrl = data.url;

        if (!checkoutUrl) {
          throw new Error("Paddle checkout URL was not returned.");
        }

        console.log("🔗 Paddle checkout URL:", checkoutUrl);
        window.location.href = checkoutUrl;
      } else {
        // Paystack checkout flow (original)
        const response = await fetch(`${API_BASE_URL}/payments/initialize`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ plan }),
        });
        const data = await readApiResponse(
          response,
          "Could not start checkout.",
        );
        const authorizationUrl = data.authorization_url;

        if (!authorizationUrl) {
          throw new Error("Checkout URL was not returned.");
        }

        console.log("🔗 Paystack checkout URL:", authorizationUrl);
        window.location.href = authorizationUrl;
      }
    } catch (err) {
      setError(err.message || "Could not start checkout.");
      setWorkingPlan("");
    }
  };

  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "0.5rem", color: "#2c3e50" }}>
          Pricing
        </h1>
        <p style={{ marginTop: 0, color: "#7f8c8d" }}>
          Current plan: <strong>{user?.plan || "free"}</strong>
        </p>

        {error && (
          <div
            style={{
              backgroundColor: "#fadbd8",
              color: "#c0392b",
              padding: "1rem",
              borderRadius: "4px",
              marginBottom: "1rem",
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            style={{
              backgroundColor: "#d5f4e6",
              color: "#27ae60",
              padding: "1rem",
              borderRadius: "4px",
              marginBottom: "1rem",
            }}
          >
            {message}
          </div>
        )}

        {/* Payment Method Selector */}
        <div
          style={{
            backgroundColor: "#ecf0f1",
            padding: "1rem",
            borderRadius: "4px",
            marginBottom: "1.5rem",
          }}
        >
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "1rem",
              color: "#2c3e50",
              fontWeight: "500",
            }}
          >
            <span>Payment Method:</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              disabled={Boolean(workingPlan)}
              style={{
                padding: "0.5rem 1rem",
                borderRadius: "4px",
                border: "1px solid #bdc3c7",
                fontSize: "1rem",
                cursor: workingPlan ? "not-allowed" : "pointer",
              }}
            >
              <option value="paystack">Paystack (Existing)</option>
              <option value="paddle">Paddle (New)</option>
            </select>
          </label>
          <p
            style={{
              marginTop: "0.5rem",
              fontSize: "0.85rem",
              color: "#7f8c8d",
            }}
          >
            {paymentMethod === "paddle"
              ? "Using Paddle for secure international payments"
              : "Using Paystack for Nigerian payments"}
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "1.5rem",
          }}
        >
          {plans.map((plan) => {
            const isCurrent = (user?.plan || "free") === plan.key;
            return (
              <div
                key={plan.key}
                style={{
                  backgroundColor: "white",
                  border: isCurrent ? "2px solid #27ae60" : "1px solid #dfe6e9",
                  borderRadius: "8px",
                  padding: "1.5rem",
                  boxShadow: "0 2px 4px rgba(0,0,0,0.06)",
                }}
              >
                <h2 style={{ marginTop: 0, color: "#2c3e50" }}>{plan.name}</h2>
                <p
                  style={{
                    fontSize: "2rem",
                    fontWeight: "bold",
                    margin: "0 0 0.5rem",
                    color: "#2c3e50",
                  }}
                >
                  {plan.price}
                </p>
                <p style={{ color: "#7f8c8d", minHeight: "44px" }}>
                  {plan.summary}
                </p>
                <ul
                  style={{
                    paddingLeft: "1.25rem",
                    color: "#2c3e50",
                    lineHeight: 1.8,
                  }}
                >
                  {plan.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                <button
                  onClick={() => startCheckout(plan.key)}
                  disabled={
                    isCurrent || plan.key === "free" || Boolean(workingPlan)
                  }
                  style={{
                    width: "100%",
                    padding: "0.75rem 1rem",
                    backgroundColor: isCurrent ? "#95a5a6" : "#3498db",
                    color: "white",
                    border: "none",
                    borderRadius: "4px",
                    cursor:
                      isCurrent || plan.key === "free" || workingPlan
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      isCurrent || plan.key === "free" || workingPlan ? 0.7 : 1,
                    fontSize: "1rem",
                  }}
                >
                  {isCurrent
                    ? "Current Plan"
                    : workingPlan === plan.key
                      ? "Starting..."
                      : plan.key === "free"
                        ? "Included"
                        : "Upgrade"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </Layout>
  );
}
