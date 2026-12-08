import { useState } from "react";
import { apiRequest } from "../lib/api";

export default function GoogleAuthButton({ onError, onLoading, disabled = false, mode = "sign-in" }) {
  const [loading, setLoading] = useState(false);

  const beginGoogleAuth = async () => {
    if (loading || disabled) return;
    setLoading(true);
    onLoading?.(true);
    onError?.(null);
    try {
      const result = await apiRequest("/auth/google/url", {}, "Google sign-in could not be started.");
      if (!result.url) throw new Error("Google sign-in is unavailable right now.");
      window.location.assign(result.url);
    } catch (error) {
      onError?.(error.message || "Google sign-in could not be started.");
      setLoading(false);
      onLoading?.(false);
    }
  };

  return (
    <button className="pf-google-button" type="button" onClick={beginGoogleAuth} disabled={disabled || loading} aria-busy={loading}>
      <svg aria-hidden="true" viewBox="0 0 48 48" width="19" height="19">
        <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.7c3.9-3.6 6-8.9 6-14.9Z" />
        <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5c-1.9 1.3-4.1 2-6.8 2-5.2 0-9.6-3.5-11.2-8.2H5.9v5.1A20 20 0 0 0 24 44Z" />
        <path fill="#FBBC05" d="M12.8 28a12 12 0 0 1 0-7.7v-5.1H5.9a20 20 0 0 0 0 17.9l6.9-5.1Z" />
        <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6.1 29.5 4 24 4A20 20 0 0 0 5.9 15.2l6.9 5.1C14.4 15.5 18.8 12 24 12Z" />
      </svg>
      {loading ? "Connecting to Google…" : mode === "sign-up" ? "Continue with Google" : "Continue with Google"}
    </button>
  );
}
