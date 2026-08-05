import { useState } from "react";
import Link from "next/link";

export default function Home() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const checkHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("http://localhost:5000/health");
      const json = await res.json();
      setHealth(json);
    } catch (err) {
      setError("Unable to reach backend. Is it running on port 5000?");
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>Automation SaaS Running</h1>
      <p>This is the frontend foundation for the SaaS MVP.</p>

      <section style={{ marginTop: "2rem" }}>
        <h2>Get Started</h2>
        <div style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
          <Link href="/register">Register</Link>
          <Link href="/login">Login</Link>
          <Link href="/dashboard">Dashboard</Link>
        </div>
      </section>

      <section style={{ marginTop: "2rem" }}>
        <h2>API Connection Test</h2>
        <button onClick={checkHealth} disabled={loading}>
          {loading ? "Checking..." : "Check Backend /health"}
        </button>

        {health && (
          <pre
            style={{
              marginTop: "1rem",
              background: "#f4f4f4",
              padding: "1rem",
            }}
          >
            {JSON.stringify(health, null, 2)}
          </pre>
        )}

        {error && (
          <p style={{ marginTop: "1rem", color: "crimson" }}>{error}</p>
        )}
      </section>
    </div>
  );
}
