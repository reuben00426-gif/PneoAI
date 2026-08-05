import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../../components/Layout";
import { readApiResponse } from "../../lib/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function WhatsAppSettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [formData, setFormData] = useState({
    verifyToken: "",
    phoneNumberId: "",
    accessToken: "",
  });
  const [webhookUrl, setWebhookUrl] = useState("");
  const [accessTokenConfigured, setAccessTokenConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      router.replace("/login");
      return;
    }

    const fetchSettings = async () => {
      try {
        const userResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const userData = await readApiResponse(userResponse, "Unauthorized.");
        setUser(userData.user);

        const settingsResponse = await fetch(
          `${API_BASE_URL}/settings/whatsapp`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        const settings = await readApiResponse(
          settingsResponse,
          "Failed to load WhatsApp settings.",
        );

        setFormData({
          verifyToken: settings.verifyToken || "",
          phoneNumberId: settings.phoneNumberId || "",
          accessToken: "",
        });
        setWebhookUrl(settings.webhookUrl || "");
        setAccessTokenConfigured(Boolean(settings.accessTokenConfigured));
      } catch (err) {
        setError(err.message || "Failed to load WhatsApp settings.");
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setMessage("");
    setError("");

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_BASE_URL}/settings/whatsapp`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const settings = await readApiResponse(
        response,
        "Failed to save WhatsApp settings.",
      );
      setFormData((prev) => ({
        ...prev,
        verifyToken: settings.verifyToken || "",
        phoneNumberId: settings.phoneNumberId || "",
        accessToken: "",
      }));
      setAccessTokenConfigured(Boolean(settings.accessTokenConfigured));
      setMessage("WhatsApp settings saved.");
    } catch (err) {
      setError(err.message || "Failed to save WhatsApp settings.");
    } finally {
      setSaving(false);
    }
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

  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading WhatsApp settings...</p>;
  }

  return (
    <Layout user={user} onLogout={handleLogout}>
      <div>
        <h1 style={{ marginTop: 0, marginBottom: "2rem", color: "#2c3e50" }}>
          WhatsApp Settings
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
          <h2 style={{ marginTop: 0, color: "#2c3e50" }}>Meta Webhook URL</h2>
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

        <form
          onSubmit={handleSave}
          style={{
            backgroundColor: "white",
            padding: "1.5rem",
            borderRadius: "8px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
          }}
        >
          <label style={{ display: "block", marginBottom: "1rem" }}>
            Verification Token
            <input
              name="verifyToken"
              value={formData.verifyToken}
              onChange={handleChange}
              disabled={saving}
              required
              style={{
                width: "100%",
                padding: "0.75rem",
                border: "1px solid #bdc3c7",
                borderRadius: "4px",
                boxSizing: "border-box",
                marginTop: "0.25rem",
              }}
            />
          </label>

          <label style={{ display: "block", marginBottom: "1rem" }}>
            Phone Number ID
            <input
              name="phoneNumberId"
              value={formData.phoneNumberId}
              onChange={handleChange}
              disabled={saving}
              required
              style={{
                width: "100%",
                padding: "0.75rem",
                border: "1px solid #bdc3c7",
                borderRadius: "4px",
                boxSizing: "border-box",
                marginTop: "0.25rem",
              }}
            />
          </label>

          <label style={{ display: "block", marginBottom: "0.5rem" }}>
            Access Token
            <input
              name="accessToken"
              type="password"
              value={formData.accessToken}
              onChange={handleChange}
              disabled={saving}
              placeholder={
                accessTokenConfigured
                  ? "Token configured. Enter a new token to replace it."
                  : "Paste Meta access token"
              }
              style={{
                width: "100%",
                padding: "0.75rem",
                border: "1px solid #bdc3c7",
                borderRadius: "4px",
                boxSizing: "border-box",
                marginTop: "0.25rem",
              }}
            />
          </label>
          <p style={{ marginTop: 0, color: "#7f8c8d", fontSize: "0.9rem" }}>
            Tokens are saved to backend environment configuration and are not
            displayed again after saving.
          </p>

          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "0.75rem 1.2rem",
              backgroundColor: "#27ae60",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: saving ? "not-allowed" : "pointer",
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </form>
      </div>
    </Layout>
  );
}
