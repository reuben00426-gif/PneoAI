import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../../components/Layout";
import { readApiResponse } from "../../lib/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const PUBLIC_WEBHOOK_BASE_URL =
  process.env.NEXT_PUBLIC_WEBHOOK_BASE_URL || "https://your-domain.com";

const generateSecret = () => {
  const bytes = new Uint8Array(24);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

export default function AutomationDetailsPage() {
  const router = useRouter();
  const { id } = router.query;
  const [user, setUser] = useState(null);
  const [automation, setAutomation] = useState(null);
  const [secretDraft, setSecretDraft] = useState("");
  const [testPayload, setTestPayload] = useState(
    JSON.stringify({ event: "test_webhook", source: "dashboard" }, null, 2),
  );
  const [loading, setLoading] = useState(true);
  const [savingSecret, setSavingSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const webhookUrl = useMemo(() => {
    if (!id) return "";
    return `${PUBLIC_WEBHOOK_BASE_URL}/webhooks/${id}`;
  }, [id]);

  const localWebhookUrl = useMemo(() => {
    if (!id) return "";
    return `${API_BASE_URL}/webhooks/${id}`;
  }, [id]);

  useEffect(() => {
    if (!router.isReady) return;

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      router.replace("/login");
      return;
    }

    const fetchData = async () => {
      try {
        const userResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const userData = await readApiResponse(userResponse, "Unauthorized.");
        setUser(userData.user);

        const automationResponse = await fetch(
          `${API_BASE_URL}/automations/${id}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        const automationData = await readApiResponse(
          automationResponse,
          "Failed to load automation.",
        );

        setAutomation(automationData);
        setSecretDraft(automationData.webhookSecret || "");
      } catch (err) {
        setError(err.message || "Failed to load automation.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, router]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setMessage("Webhook URL copied.");
      setError("");
    } catch (err) {
      setError("Unable to copy webhook URL.");
    }
  };

  const saveSecret = async (nextSecret) => {
    if (savingSecret) return;

    setSavingSecret(true);
    setMessage("");
    setError("");

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${API_BASE_URL}/automations/${id}/webhook-secret`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ webhookSecret: nextSecret || null }),
        },
      );

      const updatedAutomation = await readApiResponse(
        response,
        "Failed to save webhook secret.",
      );

      setAutomation(updatedAutomation);
      setSecretDraft(updatedAutomation.webhookSecret || "");
      setMessage(
        updatedAutomation.webhookSecret
          ? "Webhook secret saved."
          : "Webhook secret removed.",
      );
    } catch (err) {
      setError(err.message || "Failed to save webhook secret.");
    } finally {
      setSavingSecret(false);
    }
  };

  const testWebhook = async () => {
    if (testing) return;

    setTesting(true);
    setMessage("");
    setError("");

    try {
      const parsedPayload = JSON.parse(testPayload);
      const headers = { "Content-Type": "application/json" };
      if (automation?.webhookSecret) {
        headers["x-webhook-secret"] = automation.webhookSecret;
      }

      const response = await fetch(localWebhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(parsedPayload),
      });

      const data = await readApiResponse(response, "Webhook test failed.");
      setMessage(data.message || "Webhook test succeeded.");
    } catch (err) {
      setError(err.message || "Webhook test failed.");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading automation...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <button
          onClick={() => router.push("/automations")}
          style={{
            marginBottom: "1rem",
            padding: "0.6rem 1rem",
            backgroundColor: "#95a5a6",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer",
          }}
        >
          Back
        </button>

        <h1 style={{ marginTop: 0, color: "#2c3e50" }}>
          {automation?.name || "Automation Details"}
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
            padding: "1.5rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            marginBottom: "1.5rem",
          }}
        >
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>Webhook</h2>
          <label style={{ display: "block", marginBottom: "0.5rem" }}>
            Webhook URL
          </label>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <input
              readOnly
              value={webhookUrl}
              style={{
                flex: "1 1 360px",
                padding: "0.75rem",
                border: "1px solid #bdc3c7",
                borderRadius: "4px",
              }}
            />
            <button
              onClick={copyWebhookUrl}
              style={{
                padding: "0.75rem 1rem",
                backgroundColor: "#3498db",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Copy URL
            </button>
          </div>
        </div>

        <div
          style={{
            backgroundColor: "white",
            padding: "1.5rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            marginBottom: "1.5rem",
          }}
        >
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>Webhook Secret</h2>
          <input
            type="text"
            value={secretDraft}
            onChange={(event) => setSecretDraft(event.target.value)}
            disabled={savingSecret}
            placeholder="Optional secret for x-webhook-secret"
            style={{
              width: "100%",
              padding: "0.75rem",
              border: "1px solid #bdc3c7",
              borderRadius: "4px",
              boxSizing: "border-box",
              marginBottom: "1rem",
            }}
          />
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <button
              onClick={() => saveSecret(secretDraft.trim())}
              disabled={savingSecret}
              style={{
                padding: "0.75rem 1rem",
                backgroundColor: "#27ae60",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: savingSecret ? "not-allowed" : "pointer",
                opacity: savingSecret ? 0.6 : 1,
              }}
            >
              {savingSecret ? "Saving..." : "Save Secret"}
            </button>
            <button
              onClick={() => setSecretDraft(generateSecret())}
              disabled={savingSecret}
              style={{
                padding: "0.75rem 1rem",
                backgroundColor: "#2c3e50",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: savingSecret ? "not-allowed" : "pointer",
                opacity: savingSecret ? 0.6 : 1,
              }}
            >
              Generate
            </button>
            <button
              onClick={() => saveSecret(null)}
              disabled={savingSecret || !automation?.webhookSecret}
              style={{
                padding: "0.75rem 1rem",
                backgroundColor: "#e74c3c",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor:
                  savingSecret || !automation?.webhookSecret
                    ? "not-allowed"
                    : "pointer",
                opacity: savingSecret || !automation?.webhookSecret ? 0.6 : 1,
              }}
            >
              Remove
            </button>
          </div>
        </div>

        <div
          style={{
            backgroundColor: "white",
            padding: "1.5rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
          }}
        >
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>Test Webhook</h2>
          <textarea
            value={testPayload}
            onChange={(event) => setTestPayload(event.target.value)}
            disabled={testing}
            rows={7}
            style={{
              width: "100%",
              padding: "0.75rem",
              border: "1px solid #bdc3c7",
              borderRadius: "4px",
              boxSizing: "border-box",
              fontFamily: "monospace",
              marginBottom: "1rem",
            }}
          />
          <button
            onClick={testWebhook}
            disabled={testing}
            style={{
              padding: "0.75rem 1rem",
              backgroundColor: "#27ae60",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: testing ? "not-allowed" : "pointer",
              opacity: testing ? 0.6 : 1,
            }}
          >
            {testing ? "Testing..." : "Test Webhook"}
          </button>
        </div>
      </div>
    </Layout>
  );
}
