import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/useAuth";
import Head from "next/head";
import GoogleAuthButton from "../components/GoogleAuthButton";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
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
    if (loading || googleLoading || registerInProgressRef.current) {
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
    <main className="pf-auth-page">
      <Head><title>Create account | PneoFlow</title><meta name="description" content="Create a PneoFlow business automation workspace." /></Head>
      <section className="pf-auth-story" aria-label="About PneoFlow">
        <Link href="/" className="pf-brand"><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small>Business automation</small></span></Link>
        <div><h1>Build a calmer way to work.</h1><p>Create your PneoFlow account to organize customer operations, knowledge and supported automations.</p></div>
        <small>One workspace for the work your team repeats</small>
      </section>
      <section className="pf-auth-panel">
        <div className="pf-auth-card">
          <h1>Create your account</h1><p>Start with Google or create an account using your email.</p>
          <GoogleAuthButton mode="sign-up" onError={setError} onLoading={setGoogleLoading} disabled={loading} />
          <div className="pf-auth-divider"><span>or continue with email</span></div>
          <form onSubmit={handleSubmit}>
            <label htmlFor="register-email">Email address<input id="register-email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} required /></label>
            <label htmlFor="register-password">Password<input id="register-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} required /></label>
            <button type="button" className="pf-password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? "Hide password" : "Show password"}</button>
            <button type="submit" disabled={loading}>{loading ? "Creating account…" : "Create account"}</button>
          </form>
          {message && <p className="pf-auth-notice success" role="status">{message}</p>}
          {error && <p className="pf-auth-notice error" role="alert">{error}</p>}
          <p style={{ marginTop: 22 }}>Already have a PneoFlow account? <Link href="/login">Sign in</Link></p>
        </div>
      </section>
    </main>
  );
}
