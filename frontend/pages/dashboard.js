import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import { useProtectedAuth } from "../lib/useAuth";
import { apiRequest } from "../lib/api";

export default function DashboardPage() {
  const [automations, setAutomations] = useState([]);
  const [stats, setStats] = useState({ total: 0, totalRuns: 0 });
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { user, token, checkingAuth, logoutAndRedirect } = useProtectedAuth();
  const fetchInProgressRef = useRef(false);

  useEffect(() => {
    if (checkingAuth || !token) {
      return;
    }

    if (fetchInProgressRef.current) {
      return;
    }

    const fetchData = async () => {
      fetchInProgressRef.current = true;

      try {
        const automationsData = await apiRequest(
          "/automations",
          { token },
          "Failed to fetch automations.",
        );
        setAutomations(automationsData);
        setStats({
          total: automationsData.length,
          totalRuns: automationsData.length * 2,
        });
      } catch (err) {
        console.error(err);
        logoutAndRedirect();
      } finally {
        setLoading(false);
        fetchInProgressRef.current = false;
      }
    };

    fetchData();
    // Only run on initial mount with token available
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAuth, token, logoutAndRedirect]);

  const handleLogout = () => {
    logoutAndRedirect();
  };

  if (checkingAuth || loading) {
    return <p style={{ padding: "2rem" }}>Loading...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          Welcome back, {user?.email}
        </h1>

        {/* Stats Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: "1.5rem",
            marginBottom: "2rem",
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              padding: "1.5rem",
              borderRadius: "8px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <p
              style={{
                margin: "0 0 0.5rem 0",
                color: "#7f8c8d",
                fontSize: "0.9rem",
              }}
            >
              Total Automations
            </p>
            <h2 style={{ margin: 0, color: "#2c3e50" }}>{stats.total}</h2>
          </div>

          <div
            style={{
              backgroundColor: "white",
              padding: "1.5rem",
              borderRadius: "8px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <p
              style={{
                margin: "0 0 0.5rem 0",
                color: "#7f8c8d",
                fontSize: "0.9rem",
              }}
            >
              Total Runs (approx)
            </p>
            <h2 style={{ margin: 0, color: "#2c3e50" }}>{stats.totalRuns}</h2>
          </div>

          <div
            style={{
              backgroundColor: "white",
              padding: "1.5rem",
              borderRadius: "8px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <p
              style={{
                margin: "0 0 0.5rem 0",
                color: "#7f8c8d",
                fontSize: "0.9rem",
              }}
            >
              Account Status
            </p>
            <h2
              style={{
                margin: 0,
                color: "#27ae60",
                textTransform: "capitalize",
              }}
            >
              {user?.subscriptionStatus || "inactive"}
            </h2>
            <p
              style={{
                margin: "0.5rem 0 0",
                color: "#7f8c8d",
                textTransform: "capitalize",
              }}
            >
              Plan: {user?.plan || "free"}
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        <div
          style={{
            backgroundColor: "white",
            padding: "2rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
          }}
        >
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>Quick Actions</h2>
          <div style={{ display: "flex", gap: "1rem" }}>
            <button
              onClick={() => router.push("/automations")}
              style={{
                padding: "0.75rem 1.5rem",
                backgroundColor: "#3498db",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
                fontSize: "1rem",
              }}
            >
              Create New Automation
            </button>
            <button
              onClick={() => router.push("/automations")}
              style={{
                padding: "0.75rem 1.5rem",
                backgroundColor: "#95a5a6",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
                fontSize: "1rem",
              }}
            >
              View All Automations
            </button>
          </div>
        </div>

        {/* Recent Automations */}
        {automations.length > 0 && (
          <div
            style={{
              backgroundColor: "white",
              padding: "2rem",
              borderRadius: "8px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
              marginTop: "2rem",
            }}
          >
            <h2 style={{ marginTop: 0, color: "#2c3e50" }}>
              Recent Automations
            </h2>
            <div style={{ display: "grid", gap: "1rem" }}>
              {automations.slice(0, 3).map((auto) => (
                <div
                  key={auto.id}
                  style={{
                    padding: "1rem",
                    borderLeft: "4px solid #3498db",
                    backgroundColor: "#f8f9fa",
                    borderRadius: "4px",
                  }}
                >
                  <h4 style={{ margin: "0 0 0.5rem 0", color: "#2c3e50" }}>
                    {auto.name}
                  </h4>
                  <p
                    style={{
                      margin: "0 0 0.25rem 0",
                      fontSize: "0.9rem",
                      color: "#7f8c8d",
                    }}
                  >
                    <strong>Trigger:</strong> {auto.trigger}
                  </p>
                  <p
                    style={{
                      margin: "0",
                      fontSize: "0.9rem",
                      color: "#7f8c8d",
                    }}
                  >
                    <strong>Action:</strong> {auto.action}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
