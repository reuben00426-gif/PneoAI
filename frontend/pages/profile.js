import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import { readApiResponse } from "../lib/api";
import {
  getEffectivePlan,
  getSubscriptionStatusLabel,
} from "../lib/subscriptionDisplay";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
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
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          Profile
        </h1>

        <div style={{ backgroundColor: "white", padding: "2rem", borderRadius: "8px", boxShadow: "0 2px 4px rgba(0,0,0,0.1)", maxWidth: "720px" }}>
          <div style={{ display: "grid", gap: "1rem" }}>
            <div>
              <strong style={{ color: "#2c3e50" }}>Email</strong>
              <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>{user?.email}</p>
            </div>
            <div>
              <strong style={{ color: "#2c3e50" }}>Current Plan</strong>
              <p
                style={{
                  margin: "0.25rem 0 0",
                  color: "#7f8c8d",
                  textTransform: "capitalize",
                }}
              >
                {getEffectivePlan(user) || "No active plan"}
              </p>
            </div>
            <div>
              <strong style={{ color: "#2c3e50" }}>Subscription Status</strong>
              <p
                style={{
                  margin: "0.25rem 0 0",
                  color: "#7f8c8d",
                  textTransform: "capitalize",
                }}
              >
                {getSubscriptionStatusLabel(user)}
              </p>
            </div>
            <div>
              <strong style={{ color: "#2c3e50" }}>Expires At</strong>
              <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>
                {user?.expiresAt ? new Date(user.expiresAt).toLocaleString() : "No paid subscription"}
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push("/pricing")}
            style={{ marginTop: "1.5rem", padding: "0.75rem 1.5rem", backgroundColor: "#3498db", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "1rem" }}
          >
            Manage Plan
          </button>
        </div>
      </div>
    </Layout>
  );
}
