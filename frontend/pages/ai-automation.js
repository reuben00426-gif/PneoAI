import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { apiRequest } from "../lib/api";
import { useProtectedAuth } from "../lib/useAuth";

export default function AiAutomationPage() {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const { user, token, checkingAuth, logoutAndRedirect } = useProtectedAuth();

  const handleLogout = () => {
    logoutAndRedirect();
  };

  const waitForAiJob = async (aiJobId) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const job = await apiRequest(
        `/ai/jobs/${aiJobId}`,
        { token },
        "Failed to fetch AI job.",
      );

      if (job.status === "completed" && job.automation) {
        return job.automation;
      }

      if (job.status === "failed") {
        throw new Error(job.error || "AI generation failed.");
      }

      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    throw new Error("AI generation is still running. Please try again shortly.");
  };

  const generateAutomation = async (event) => {
    event.preventDefault();
    if (generating) return;

    const description = text.trim();
    if (!description) {
      setError("Describe what you want your automation to do.");
      setMessage("");
      return;
    }

    setGenerating(true);
    setError("");
    setMessage("");
    setPreview(null);

    try {
      const data = await apiRequest(
        "/ai/generate-automation",
        {
          method: "POST",
          token,
          body: JSON.stringify({ text: description }),
        },
        "Failed to generate automation.",
      );
      setPreview(data.preview);

      setMessage(data.mode === "mock"
        ? "Built-in template preview created. Configure the AI provider to generate an AI draft."
        : "AI draft generated. Review it before saving.");
    } catch (err) {
      setError(err.message || "Failed to generate automation.");
    } finally {
      setGenerating(false);
    }
  };

  const acceptAutomation = async () => {
    if (!preview || saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await apiRequest(
        "/ai/save-automation",
        {
          method: "POST",
          token,
          body: JSON.stringify({ automation: preview }),
        },
        "Failed to save automation.",
      );
      setPreview(null);
      setText("");
      setMessage("Automation saved successfully.");
    } catch (err) {
      setError(err.message || "Failed to save automation.");
    } finally {
      setSaving(false);
    }
  };

  const rejectAutomation = () => {
    setPreview(null);
    setMessage("");
    setError("");
  };

  if (checkingAuth) {
    return <p style={{ padding: "2rem" }}>Loading...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          AI Automation Builder
        </h1>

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

        <div
          style={{
            backgroundColor: "white",
            padding: "2rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            marginBottom: "2rem",
          }}
        >
          <form onSubmit={generateAutomation}>
            <label
              htmlFor="automation-description"
              style={{
                display: "block",
                marginBottom: "0.5rem",
                fontWeight: "bold",
                color: "#2c3e50",
              }}
            >
              Describe what you want your automation to do
            </label>
            <textarea
              id="automation-description"
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={generating || saving}
              rows={6}
              placeholder="When a customer asks for price, reply politely and send product details"
              style={{
                width: "100%",
                padding: "0.75rem",
                border: "1px solid #bdc3c7",
                borderRadius: "4px",
                boxSizing: "border-box",
                fontSize: "1rem",
                resize: "vertical",
                marginBottom: "1rem",
              }}
            />
            <button
              type="submit"
              disabled={generating || saving}
              style={{
                padding: "0.75rem 1.5rem",
                backgroundColor: "#3498db",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: generating || saving ? "not-allowed" : "pointer",
                opacity: generating || saving ? 0.6 : 1,
                fontSize: "1rem",
              }}
            >
              {generating ? "Generating..." : "Generate Automation"}
            </button>
          </form>
        </div>

        {preview && (
          <div
            style={{
              backgroundColor: "white",
              padding: "2rem",
              borderRadius: "8px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <h2 style={{ marginTop: 0, color: "#2c3e50" }}>
              Generated Automation Preview
            </h2>

            <div style={{ display: "grid", gap: "1rem", marginBottom: "1.5rem" }}>
              <div>
                <strong style={{ color: "#2c3e50" }}>Name</strong>
                <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>
                  {preview.name}
                </p>
              </div>
              <div>
                <strong style={{ color: "#2c3e50" }}>Trigger</strong>
                <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>
                  {preview.trigger}
                </p>
              </div>
              <div>
                <strong style={{ color: "#2c3e50" }}>Trigger type</strong>
                <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>
                  {preview.triggerType || "manual"}
                </p>
              </div>
              <div>
                <strong style={{ color: "#2c3e50" }}>Action</strong>
                <p style={{ margin: "0.25rem 0 0", color: "#7f8c8d" }}>
                  {preview.action}
                </p>
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                onClick={acceptAutomation}
                disabled={saving}
                style={{
                  padding: "0.75rem 1.5rem",
                  backgroundColor: "#27ae60",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: saving ? "not-allowed" : "pointer",
                  opacity: saving ? 0.6 : 1,
                  fontSize: "1rem",
                }}
              >
                {saving ? "Saving..." : "Accept"}
              </button>
              <button
                onClick={rejectAutomation}
                disabled={saving}
                style={{
                  padding: "0.75rem 1.5rem",
                  backgroundColor: "#95a5a6",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: saving ? "not-allowed" : "pointer",
                  opacity: saving ? 0.6 : 1,
                  fontSize: "1rem",
                }}
              >
                Reject
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
