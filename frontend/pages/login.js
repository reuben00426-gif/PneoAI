import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/useAuth";
import Head from "next/head";
import GoogleAuthButton from "../components/GoogleAuthButton";

const googleErrors = {
  cancelled: "Google sign-in was cancelled. You can try again or sign in with email.",
  invalid_state: "Google sign-in expired or could not be verified. Please try again.",
  temporarily_unavailable: "Google sign-in is temporarily unavailable. Please try again.",
  account_link_required: "An account already uses this email. Sign in with your password, then connect Google from your profile.",
  google_account_already_linked: "That Google account is already connected to another PneoFlow account.",
  different_google_account_linked: "A different Google account is already connected to this PneoFlow account.",
  email_mismatch: "Use a Google account with the same verified email as your PneoFlow account.",
  email_unverified: "Google could not verify that email address. Try another Google account.",
  authentication_failed: "Google sign-in could not be completed. Please try again.",
};

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const router = useRouter();
  const { login, isAuthenticated, isInitialized } = useAuth();
  const loginInProgressRef = useRef(false);
  const googleError = typeof router.query.google_error === "string"
    ? googleErrors[router.query.google_error] || googleErrors.authentication_failed
    : null;

  // Redirect if already authenticated
  useEffect(() => {
    if (isInitialized && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isInitialized, isAuthenticated, router]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    // Prevent duplicate submissions
    if (loading || googleLoading || loginInProgressRef.current) {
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
          {googleError && <p className="pf-auth-notice error" role="alert">{googleError}</p>}
          <GoogleAuthButton onError={setError} onLoading={setGoogleLoading} disabled={loading} />
          <div className="pf-auth-divider"><span>or sign in with email</span></div>
          <form onSubmit={handleSubmit}>
            <label htmlFor="login-email">Email address<input id="login-email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading || googleLoading} required /></label>
            <label htmlFor="login-password">Password<input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading || googleLoading} required /></label>
            <button type="button" className="pf-password-toggle" aria-pressed={showPassword} disabled={loading || googleLoading} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? "Hide password" : "Show password"}</button>
            <button type="submit" disabled={loading || googleLoading}>{loading ? "Signing in…" : "Sign in"}</button>
          </form>
          {error && <p className="pf-auth-notice error" role="alert">{error}</p>}
          <p style={{ marginTop: 22 }}>New to PneoFlow? <Link href="/register">Create an account</Link></p>
        </div>
      </section>
    </main>
  );
}
