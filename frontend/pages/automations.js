import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import { apiRequest } from "../lib/api";
import { useProtectedAuth } from "../lib/useAuth";

export default function AutomationsPage() {
  const [automations, setAutomations] = useState([]);
  const [logsMap, setLogsMap] = useState({});
  const [logsVisible, setLogsVisible] = useState({});
  const [executableMap, setExecutableMap] = useState({});
  const [runningId, setRunningId] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    triggerType: "manual",
    trigger: "",
    action: "",
  });

  const router = useRouter();
  const { user, token, checkingAuth, logoutAndRedirect } = useProtectedAuth();

  useEffect(() => {
    if (checkingAuth || !token) {
      return;
    }

    const fetchData = async () => {
      try {
        const automationsData = await apiRequest(
          "/automations",
          { token },
          "Failed to fetch automations.",
        );
        setAutomations(automationsData);
      } catch (err) {
        console.error(err);
        logoutAndRedirect();
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [checkingAuth, token, logoutAndRedirect]);

  const handleLogout = () => {
    logoutAndRedirect();
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleCreateAutomation = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const payload = {
      name: formData.name.trim(),
      triggerType: formData.triggerType,
      trigger: formData.trigger.trim(),
      action: formData.action.trim(),
    };

    if (!payload.name || !payload.trigger || !payload.action) {
      setError("Name, trigger, and action are required.");
      setSuccessMsg("");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccessMsg("");

    try {
      const data = await apiRequest(
        "/automations",
        {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        },
        "Failed to create automation.",
      );

      setAutomations((prev) => [data, ...prev]);
      setFormData({ name: "", triggerType: "manual", trigger: "", action: "" });
      setSuccessMsg("Automation created successfully.");

      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      setError(err.message || "Failed to create automation. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fetchLogs = async (id) => {
    try {
      const data = await apiRequest(
        `/automations/${id}/logs`,
        { token },
        "Failed to load logs.",
      );
      setLogsMap((prev) => ({ ...prev, [id]: data }));
    } catch (err) {
      setError(err.message || "Failed to load logs.");
    }
  };

  const runAutomation = async (id) => {
    if (runningId) return;

    try {
      setRunningId(id);
      setError("");
      const data = await apiRequest(
        `/automations/${id}/run`,
        {
          method: "POST",
          token,
        },
        "Failed to run automation.",
      );

      // Update UI with queued status
      setExecutableMap((prev) => ({
        ...prev,
        [id]: {
          status: data.status || "queued",
          executionJobId: data.executionJobId,
          bullJobId: data.bullJobId,
          queuedAt: new Date(),
        },
      }));

      // Fetch logs after a short delay to see the queued entry
      setTimeout(() => fetchLogs(id), 500);
      setSuccessMsg(
        data.message ||
          "Automation queued for execution. Check logs for updates.",
      );
      setTimeout(() => setSuccessMsg(""), 4000);
    } catch (err) {
      await fetchLogs(id);
      setError(err.message || "Failed to queue automation. Please try again.");
    } finally {
      setRunningId(null);
    }
  };

  const toggleLogs = async (id) => {
    const visible = logsVisible[id];
    if (visible) {
      setLogsVisible((prev) => ({ ...prev, [id]: false }));
      return;
    }
    await fetchLogs(id);
    setLogsVisible((prev) => ({ ...prev, [id]: true }));
  };

  if (checkingAuth || loading) {
    return <p style={{ padding: "2rem" }}>Loading...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          Automations
        </h1>

        {/* Create Automation Form */}
        <div
          style={{
            backgroundColor: "white",
            padding: "2rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            marginBottom: "2rem",
          }}
        >
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>
            Create New Automation
          </h2>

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

          {successMsg && (
            <div
              style={{
                backgroundColor: "#d5f4e6",
                color: "#27ae60",
                padding: "1rem",
                borderRadius: "4px",
                marginBottom: "1rem",
              }}
            >
              {successMsg}
            </div>
          )}

          <form onSubmit={handleCreateAutomation}>
            <div style={{ marginBottom: "1rem" }}>
              <label
                style={{
                  display: "block",
                  marginBottom: "0.5rem",
                  fontWeight: "bold",
                }}
              >
                Trigger Type:
              </label>
              <select
                name="triggerType"
                value={formData.triggerType}
                onChange={handleInputChange}
                disabled={submitting}
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  border: "1px solid #bdc3c7",
                  borderRadius: "4px",
                  fontSize: "1rem",
                  boxSizing: "border-box",
                }}
              >
                <option value="manual">Manual</option>
                <option value="webhook">Webhook</option>
                <option value="whatsapp_message">WhatsApp Message</option>
              </select>
            </div>

            <div style={{ marginBottom: "1rem" }}>
              <label
                style={{
                  display: "block",
                  marginBottom: "0.5rem",
                  fontWeight: "bold",
                }}
              >
                Automation Name:
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                disabled={submitting}
                placeholder="e.g., Record new signup"
                required
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  border: "1px solid #bdc3c7",
                  borderRadius: "4px",
                  fontSize: "1rem",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: "1rem" }}>
              <label
                style={{
                  display: "block",
                  marginBottom: "0.5rem",
                  fontWeight: "bold",
                }}
              >
                Trigger:
              </label>
              <input
                type="text"
                name="trigger"
                value={formData.trigger}
                onChange={handleInputChange}
                disabled={submitting}
                placeholder="e.g., user_signup"
                required
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  border: "1px solid #bdc3c7",
                  borderRadius: "4px",
                  fontSize: "1rem",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: "1.5rem" }}>
              <label
                style={{
                  display: "block",
                  marginBottom: "0.5rem",
                  fontWeight: "bold",
                }}
              >
                Action (format: type:payload):
              </label>
              <input
                type="text"
                name="action"
                value={formData.action}
                onChange={handleInputChange}
                disabled={submitting}
                placeholder={formData.triggerType === "whatsapp_message" ? "e.g., reply:Welcome!" : "e.g., log:User registered"}
                required
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  border: "1px solid #bdc3c7",
                  borderRadius: "4px",
                  fontSize: "1rem",
                  boxSizing: "border-box",
                }}
              />
              <small
                style={{
                  color: "#7f8c8d",
                  marginTop: "0.25rem",
                  display: "block",
                }}
              >
                {formData.triggerType === "whatsapp_message"
                  ? "WhatsApp triggers can send a reply or record an internal log."
                  : "Manual and generic webhook triggers can record an internal log only; message delivery is WhatsApp-only."}
              </small>
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "0.75rem 2rem",
                backgroundColor: "#3498db",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.6 : 1,
                fontSize: "1rem",
              }}
            >
              {submitting ? "Creating..." : "Create Automation"}
            </button>
          </form>
        </div>

        {/* Automations List */}
        <div>
          <h2 style={{ color: "#2c3e50", marginBottom: "1rem" }}>
            Your Automations
          </h2>

          {automations.length === 0 ? (
            <div
              style={{
                backgroundColor: "white",
                padding: "2rem",
                borderRadius: "8px",
                textAlign: "center",
                color: "#7f8c8d",
              }}
            >
              <p>No automations yet. Create one to get started!</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "1.5rem" }}>
              {automations.map((automation) => (
                <div
                  key={automation.id}
                  style={{
                    backgroundColor: "white",
                    border: "1px solid #ecf0f1",
                    borderRadius: "8px",
                    padding: "1.5rem",
                    boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "start",
                      marginBottom: "1rem",
                    }}
                  >
                    <div>
                      <h3 style={{ margin: "0 0 0.5rem 0", color: "#2c3e50" }}>
                        {automation.name}
                      </h3>
                      <p
                        style={{
                          margin: "0.25rem 0",
                          fontSize: "0.9rem",
                          color: "#7f8c8d",
                        }}
                      >
                        <strong>Trigger:</strong> {automation.trigger}
                      </p>
                      <p
                        style={{
                          margin: "0.25rem 0",
                          fontSize: "0.9rem",
                          color: "#7f8c8d",
                        }}
                      >
                        <strong>Type:</strong>{" "}
                        {automation.triggerType || "manual"}
                      </p>
                      <p
                        style={{
                          margin: "0.25rem 0",
                          fontSize: "0.9rem",
                          color: "#7f8c8d",
                        }}
                      >
                        <strong>Action:</strong> {automation.action}
                      </p>
                      <p
                        style={{
                          margin: "0.5rem 0 0 0",
                          fontSize: "0.85rem",
                          color: "#95a5a6",
                        }}
                      >
                        Created:{" "}
                        {new Date(automation.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      marginBottom: "1rem",
                    }}
                  >
                    <button
                      onClick={() => runAutomation(automation.id)}
                      disabled={Boolean(runningId)}
                      style={{
                        padding: "0.6rem 1.2rem",
                        backgroundColor: "#27ae60",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: runningId ? "not-allowed" : "pointer",
                        opacity: runningId ? 0.6 : 1,
                        fontSize: "0.9rem",
                      }}
                    >
                      {runningId === automation.id ? "Running..." : "Run"}
                    </button>
                    <button
                      onClick={() => toggleLogs(automation.id)}
                      style={{
                        padding: "0.6rem 1.2rem",
                        backgroundColor: "#3498db",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "0.9rem",
                      }}
                    >
                      {logsVisible[automation.id] ? "Hide Logs" : "Show Logs"}
                    </button>
                    <button
                      onClick={() =>
                        router.push(`/automations/${automation.id}`)
                      }
                      style={{
                        padding: "0.6rem 1.2rem",
                        backgroundColor: "#2c3e50",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "0.9rem",
                      }}
                    >
                      Details
                    </button>
                  </div>

                  {logsVisible[automation.id] && (
                    <div
                      style={{
                        backgroundColor: "#f8f9fa",
                        padding: "1rem",
                        borderRadius: "4px",
                        borderLeft: "4px solid #3498db",
                      }}
                    >
                      <h4 style={{ margin: "0 0 1rem 0", color: "#2c3e50" }}>
                        Execution Logs
                      </h4>

                      {/* Queue Status Indicator */}
                      {executableMap[automation.id] && (
                        <div
                          style={{
                            backgroundColor: "#e3f2fd",
                            padding: "0.75rem",
                            borderRadius: "4px",
                            marginBottom: "1rem",
                            borderLeft: "3px solid #2196f3",
                          }}
                        >
                          <p
                            style={{
                              margin: "0 0 0.25rem 0",
                              fontSize: "0.9rem",
                            }}
                          >
                            <strong>Queue Status:</strong>{" "}
                            <span
                              style={{
                                textTransform: "uppercase",
                                fontWeight: "bold",
                                color:
                                  executableMap[automation.id].status ===
                                  "completed"
                                    ? "#27ae60"
                                    : executableMap[automation.id].status ===
                                        "failed"
                                      ? "#e74c3c"
                                      : "#3498db",
                              }}
                            >
                              {executableMap[automation.id].status}
                            </span>
                          </p>
                          {executableMap[automation.id].fallback && (
                            <p
                              style={{
                                margin: "0.25rem 0 0 0",
                                fontSize: "0.8rem",
                                color: "#f39c12",
                                fontWeight: "bold",
                              }}
                            >
                              ⚠️ Direct execution (queue unavailable)
                            </p>
                          )}
                          <p
                            style={{
                              margin: "0.25rem 0 0 0",
                              fontSize: "0.8rem",
                              color: "#7f8c8d",
                            }}
                          >
                            Job ID:{" "}
                            {executableMap[automation.id].executionJobId}
                          </p>
                        </div>
                      )}

                      {(logsMap[automation.id] || []).length === 0 ? (
                        <p style={{ color: "#95a5a6", margin: 0 }}>
                          No logs yet. Run the automation to generate logs.
                        </p>
                      ) : (
                        <div style={{ display: "grid", gap: "0.75rem" }}>
                          {(logsMap[automation.id] || []).map((log) => (
                            <div
                              key={log.id}
                              style={{
                                padding: "0.75rem",
                                backgroundColor: "white",
                                borderRadius: "4px",
                                borderLeft: `3px solid ${
                                  log.status === "failed"
                                    ? "#e74c3c"
                                    : "#2ecc71"
                                }`,
                              }}
                            >
                              <p
                                style={{
                                  margin: "0 0 0.25rem 0",
                                  fontSize: "0.9rem",
                                  color: "#2c3e50",
                                }}
                              >
                                {log.message}
                              </p>
                              <p
                                style={{
                                  margin: "0 0 0.25rem 0",
                                  fontSize: "0.8rem",
                                  color:
                                    log.status === "failed"
                                      ? "#c0392b"
                                      : "#27ae60",
                                  fontWeight: "bold",
                                  textTransform: "capitalize",
                                }}
                              >
                                {log.status || "success"}
                              </p>
                              {log.executionTime && (
                                <p
                                  style={{
                                    margin: "0.25rem 0 0 0",
                                    fontSize: "0.8rem",
                                    color: "#7f8c8d",
                                  }}
                                >
                                  Execution time: {log.executionTime.toFixed(2)}
                                  s
                                </p>
                              )}
                              {log.retryCount > 0 && (
                                <p
                                  style={{
                                    margin: "0.25rem 0 0 0",
                                    fontSize: "0.8rem",
                                    color: "#f39c12",
                                  }}
                                >
                                  Retry attempt: {log.retryCount}
                                </p>
                              )}
                              <p
                                style={{
                                  margin: "0.25rem 0 0 0",
                                  fontSize: "0.8rem",
                                  color: "#95a5a6",
                                }}
                              >
                                {new Date(log.createdAt).toLocaleString()}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
