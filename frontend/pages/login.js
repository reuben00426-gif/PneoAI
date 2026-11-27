import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/useAuth";
import Head from "next/head";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const { login, isAuthenticated, isInitialized } = useAuth();
  const loginInProgressRef = useRef(false);

  // Redirect if already authenticated
  useEffect(() => {
    if (isInitialized && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isInitialized, isAuthenticated, router]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    // Prevent duplicate submissions
    if (loading || loginInProgressRef.current) {
      return;
    }

    const normalizedEmail = email.trim();
    const normalizedPassword = password.trim();
    if (!normalizedEmail || !normalizedPassword) {
      setError("Email and password are required.");
      return;
    }

    setError(null);
    setLoading(true);
    loginInProgressRef.current = true;

    try {
      await login(normalizedEmail, normalizedPassword);
      router.push("/dashboard");
    } catch (err) {
      setError(err.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
      loginInProgressRef.current = false;
    }
  };

  return (
    <main className="pf-auth-page">
      <Head><title>Sign in | PneoFlow</title><meta name="description" content="Sign in to your PneoFlow business automation workspace." /></Head>
      <section className="pf-auth-story" aria-label="About PneoFlow">
        <Link href="/" className="pf-brand"><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small>Business automation</small></span></Link>
        <div><h1>Make business workflows feel effortless.</h1><p>Bring your automations, customer operations and approved business knowledge together in one workspace.</p></div>
        <small>Secure access to your PneoFlow workspace</small>
      </section>
      <section className="pf-auth-panel">
        <div className="pf-auth-card">
          <h1>Welcome back</h1><p>Sign in to continue to your workspace.</p>
          <form onSubmit={handleSubmit}>
            <label htmlFor="login-email">Email address<input id="login-email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} required /></label>
            <label htmlFor="login-password">Password<input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} required /></label>
            <button type="button" className="pf-password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? "Hide password" : "Show password"}</button>
            <button type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
          </form>
          {error && <p className="pf-auth-notice error" role="alert">{error}</p>}
          <p style={{ marginTop: 22 }}>New to PneoFlow? <Link href="/register">Create an account</Link></p>
        </div>
      </section>
    </main>
  );
}
