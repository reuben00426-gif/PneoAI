import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/useAuth";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { register, isAuthenticated, isInitialized } = useAuth();
  const registerInProgressRef = useRef(false);

  // Redirect if already authenticated
  useEffect(() => {
    if (isInitialized && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isInitialized, isAuthenticated, router]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    // Prevent duplicate submissions
    if (loading || registerInProgressRef.current) {
      return;
    }

    const normalizedEmail = email.trim();
    const normalizedPassword = password.trim();
    if (!normalizedEmail || !normalizedPassword) {
      setError("Email and password are required.");
      setMessage(null);
      return;
    }

    setLoading(true);
    setMessage(null);
    setError(null);
    registerInProgressRef.current = true;

    try {
      await register(normalizedEmail, normalizedPassword);
      setMessage("Registration successful. You can now log in.");
      setEmail("");
      setPassword("");
    } catch (err) {
      setError(err.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
      registerInProgressRef.current = false;
    }
  };

  return (
    <div
      style={{
        padding: "2rem",
        fontFamily: "system-ui, sans-serif",
        maxWidth: "420px",
        margin: "0 auto",
      }}
    >
      <h1>Register</h1>
      <form onSubmit={handleSubmit}>
        <label style={{ display: "block", marginBottom: "0.5rem" }}>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
            style={{ width: "100%", padding: "0.75rem", marginTop: "0.25rem" }}
          />
        </label>

        <label style={{ display: "block", marginBottom: "0.5rem" }}>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
            style={{ width: "100%", padding: "0.75rem", marginTop: "0.25rem" }}
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          style={{ marginTop: "1rem", padding: "0.75rem 1rem" }}
        >
          {loading ? "Registering..." : "Register"}
        </button>
      </form>

      {message && (
        <p style={{ marginTop: "1rem", color: "green" }}>{message}</p>
      )}
      {error && <p style={{ marginTop: "1rem", color: "crimson" }}>{error}</p>}

      <p style={{ marginTop: "1.5rem" }}>
        Already have an account? <Link href="/login">Login</Link>
      </p>
    </div>
  );
}
