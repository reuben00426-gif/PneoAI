import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import { readApiResponse } from "../lib/api";

export default function LogsPage() {
  const [user, setUser] = useState(null);
  const [automations, setAutomations] = useState([]);
  const [allLogs, setAllLogs] = useState([]);
  const [filteredLogs, setFilteredLogs] = useState([]);
  const [selectedAutomation, setSelectedAutomation] = useState("all");
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      router.replace("/login");
      return;
    }

    const fetchData = async () => {
      try {
        const userResponse = await fetch("http://localhost:5000/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
        });

        const userData = await userResponse.json();
        if (!userResponse.ok) {
          throw new Error(userData.error || "Unauthorized");
        }
        setUser(userData.user);

        const automationsResponse = await fetch(
          "http://localhost:5000/automations",
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        const automationsData = await automationsResponse.json();
        if (!automationsResponse.ok) {
          throw new Error(
            automationsData.error || "Failed to fetch automations",
          );
        }

        setAutomations(automationsData);

        // Fetch logs for all automations
        const allLogsData = [];
        for (const automation of automationsData) {
          try {
            const logsResponse = await fetch(
              `http://localhost:5000/automations/${automation.id}/logs`,
              {
                headers: { Authorization: `Bearer ${token}` },
              },
            );

            const logs = await readApiResponse(
              logsResponse,
              "Failed to fetch logs.",
            );
            allLogsData.push(
              ...logs.map((log) => ({
                ...log,
                automationId: automation.id,
                automationName: automation.name,
              })),
            );
          } catch (err) {
            console.error(`Failed to fetch logs for ${automation.id}:`, err);
          }
        }

        // Sort by creation date, newest first
        allLogsData.sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        );

        setAllLogs(allLogsData);
        setFilteredLogs(allLogsData);
      } catch (err) {
        console.error(err);
        localStorage.removeItem("token");
        router.replace("/login");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const handleFilterChange = (automationId) => {
    setSelectedAutomation(automationId);

    if (automationId === "all") {
      setFilteredLogs(allLogs);
    } else {
      setFilteredLogs(
        allLogs.filter((log) => log.automationId === automationId),
      );
    }
  };

  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading logs...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          Execution Logs
        </h1>

        {/* Filter Section */}
        <div
          style={{
            backgroundColor: "white",
            padding: "1.5rem",
            borderRadius: "8px",
            marginBottom: "2rem",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
          }}
        >
          <label
            style={{
              display: "block",
              marginBottom: "0.5rem",
              fontWeight: "bold",
              color: "#2c3e50",
            }}
          >
            Filter by Automation:
          </label>
          <select
            value={selectedAutomation}
            onChange={(e) => handleFilterChange(e.target.value)}
            style={{
              padding: "0.75rem",
              border: "1px solid #bdc3c7",
              borderRadius: "4px",
              fontSize: "1rem",
              cursor: "pointer",
              minWidth: "250px",
            }}
          >
            <option value="all">All Automations</option>
            {automations.map((auto) => (
              <option key={auto.id} value={auto.id}>
                {auto.name}
              </option>
            ))}
          </select>
        </div>

        {/* Logs Display */}
        <div>
          <h2 style={{ color: "#2c3e50", marginBottom: "1rem" }}>
            {selectedAutomation === "all"
              ? "All Logs"
              : `Logs for "${automations.find((a) => a.id === selectedAutomation)?.name || "Unknown"}"`}
          </h2>

          {filteredLogs.length === 0 ? (
            <div
              style={{
                backgroundColor: "white",
                padding: "2rem",
                borderRadius: "8px",
                textAlign: "center",
                color: "#7f8c8d",
                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
              }}
            >
              <p>No logs available. Run an automation to generate logs.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "1rem" }}>
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    backgroundColor: "white",
                    padding: "1.5rem",
                    borderRadius: "8px",
                    borderLeft: `4px solid ${
                      log.status === "failed" ? "#e74c3c" : "#3498db"
                    }`,
                    boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "start",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          margin: "0 0 0.25rem 0",
                          color: "#2c3e50",
                          fontSize: "1rem",
                        }}
                      >
                        {log.automationName}
                      </h3>
                      <p
                        style={{
                          margin: 0,
                          fontSize: "0.9rem",
                          color: "#7f8c8d",
                        }}
                      >
                        {log.message}
                      </p>
                      <p
                        style={{
                          margin: "0.5rem 0 0 0",
                          fontSize: "0.8rem",
                          color:
                            log.status === "failed" ? "#c0392b" : "#27ae60",
                          fontWeight: "bold",
                          textTransform: "capitalize",
                        }}
                      >
                        {log.status || "success"}
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "1rem",
                      marginTop: "0.75rem",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.8rem",
                        color: "#95a5a6",
                        backgroundColor: "#ecf0f1",
                        padding: "0.25rem 0.75rem",
                        borderRadius: "4px",
                      }}
                    >
                      Date: {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                    <span
                      style={{
                        fontSize: "0.8rem",
                        color: "#95a5a6",
                        backgroundColor: "#ecf0f1",
                        padding: "0.25rem 0.75rem",
                        borderRadius: "4px",
                      }}
                    >
                      Time: {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary Stats */}
        {allLogs.length > 0 && (
          <div
            style={{
              backgroundColor: "white",
              padding: "1.5rem",
              borderRadius: "8px",
              marginTop: "2rem",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <h3 style={{ margin: "0 0 1rem 0", color: "#2c3e50" }}>Summary</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "1rem",
              }}
            >
              <div>
                <p
                  style={{
                    margin: "0 0 0.5rem 0",
                    color: "#7f8c8d",
                    fontSize: "0.9rem",
                  }}
                >
                  Total Logs
                </p>
                <h2 style={{ margin: 0, color: "#2c3e50" }}>
                  {allLogs.length}
                </h2>
              </div>
              <div>
                <p
                  style={{
                    margin: "0 0 0.5rem 0",
                    color: "#7f8c8d",
                    fontSize: "0.9rem",
                  }}
                >
                  Total Automations
                </p>
                <h2 style={{ margin: 0, color: "#2c3e50" }}>
                  {automations.length}
                </h2>
              </div>
              <div>
                <p
                  style={{
                    margin: "0 0 0.5rem 0",
                    color: "#7f8c8d",
                    fontSize: "0.9rem",
                  }}
                >
                  Avg Runs per Automation
                </p>
                <h2 style={{ margin: 0, color: "#2c3e50" }}>
                  {automations.length > 0
                    ? (allLogs.length / automations.length).toFixed(1)
                    : "0"}
                </h2>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
