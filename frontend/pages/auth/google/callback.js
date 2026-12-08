import { useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest } from "../../../lib/api";
import { useAuth } from "../../../lib/useAuth";

const errorMessages = {
  invalid_state: "This Google sign-in expired or could not be verified. Please try again.",
  cancelled: "Google sign-in was cancelled.",
  account_link_required: "An account already uses this email. Sign in with your password, then connect Google from your profile.",
  google_account_already_linked: "That Google account is already connected to another PneoFlow account.",
  different_google_account_linked: "A different Google account is already connected to this PneoFlow account.",
  email_mismatch: "Use a Google account with the same verified email as your PneoFlow account.",
  email_unverified: "Google could not verify that email address. Try another Google account.",
  temporarily_unavailable: "Google sign-in is temporarily unavailable. Please try again.",
  authentication_failed: "Google sign-in could not be completed. Please try again.",
};

export default function GoogleCallbackPage() {
  const router = useRouter();
  const { completeLogin } = useAuth();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const started = useRef(false);

  useEffect(() => {
    if (!router.isReady || started.current) return;
    const code = typeof router.query.code === "string" ? router.query.code : "";
    const errorCode = typeof router.query.google_error === "string" ? router.query.google_error : "";
    if (!code) {
      setError(errorMessages[errorCode] || errorMessages.authentication_failed);
      setLoading(false);
      return;
    }

    started.current = true;
    let active = true;
    apiRequest("/auth/google/exchange", {
      method: "POST",
      body: JSON.stringify({ code }),
    }, "Google sign-in expired. Please try again.")
      .then((session) => {
        if (!active) return;
        completeLogin(session);
        router.replace("/dashboard");
      })
      .catch((exchangeError) => {
        if (active) setError(exchangeError.message || "Google sign-in could not be completed.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [router, router.isReady, router.query.code, router.query.google_error, completeLogin]);

  return (
    <main className="pf-auth-callback">
      <Head><title>Completing sign-in | PneoFlow</title></Head>
      <section className="pf-auth-callback-card" aria-live="polite">
        <Link href="/" className="pf-brand"><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small>Powered by Pneo AI</small></span></Link>
        {loading ? <><span className="pf-auth-spinner" aria-hidden="true" /><h1>Finishing your sign-in</h1><p>Your secure session is being prepared.</p></> : error ? <><h1>Sign-in could not be completed</h1><p role="alert">{error}</p><Link className="pf-button-primary" href="/login">Return to sign in</Link></> : null}
      </section>
    </main>
  );
}
