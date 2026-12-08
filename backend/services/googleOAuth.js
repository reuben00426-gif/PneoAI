const crypto = require("node:crypto");

const createOAuthError = (message, statusCode = 503, code = "google_oauth_unavailable") => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const getGoogleOAuthConfig = (env = process.env) => {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const callbackUrl = env.GOOGLE_CALLBACK_URL?.trim();
  if (!clientId || !clientSecret || !callbackUrl) {
    throw createOAuthError("Google sign-in is not configured.");
  }

  let callback;
  try {
    callback = new URL(callbackUrl);
  } catch {
    throw createOAuthError("Google sign-in callback configuration is invalid.");
  }
  const production = env.NODE_ENV === "production";
  if (
    (production && callback.protocol !== "https:") ||
    (!production && !["https:", "http:"].includes(callback.protocol)) ||
    callback.username || callback.password || callback.search || callback.hash ||
    callback.pathname !== "/auth/google/callback"
  ) {
    throw createOAuthError("Google sign-in callback configuration is invalid.");
  }

  const frontendSetting = env.FRONTEND_URL?.trim() || (production
    ? "https://pneoflow.netlify.app"
    : "http://localhost:3000");
  let frontend;
  try {
    frontend = new URL(frontendSetting);
  } catch {
    throw createOAuthError("Google sign-in frontend configuration is invalid.");
  }
  if (
    (production && frontend.protocol !== "https:") ||
    frontend.username || frontend.password || frontend.search || frontend.hash
  ) {
    throw createOAuthError("Google sign-in frontend configuration is invalid.");
  }

  return { clientId, clientSecret, callbackUrl: callback.href, frontendOrigin: frontend.origin };
};

const createOAuthState = () => crypto.randomBytes(32).toString("base64url");
const createPkceVerifier = () => crypto.randomBytes(48).toString("base64url");
const createPkceChallenge = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");

const buildGoogleAuthorizationUrl = ({ config, state, codeChallenge }) => {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.href;
};

const exchangeGoogleCode = async ({ code, verifier, config, fetchImpl = fetch }) => {
  let response;
  try {
    response = await fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.callbackUrl,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw createOAuthError("Google sign-in could not reach the identity provider.", 502, "google_provider_unavailable");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string" || !data.access_token) {
    throw createOAuthError("Google sign-in could not be completed. Please try again.", 401, "google_code_exchange_failed");
  }
  return data.access_token;
};

const getVerifiedGoogleIdentity = async (accessToken, fetchImpl = fetch) => {
  let response;
  try {
    response = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw createOAuthError("Google sign-in could not verify your account.", 502, "google_userinfo_unavailable");
  }
  const profile = await response.json().catch(() => ({}));
  if (
    !response.ok || typeof profile.sub !== "string" || !profile.sub ||
    typeof profile.email !== "string" || !profile.email.includes("@") ||
    profile.email_verified !== true
  ) {
    throw createOAuthError("Google did not return a verified email address.", 401, "google_email_unverified");
  }
  return { subject: profile.sub, email: profile.email.trim().toLowerCase() };
};

module.exports = {
  buildGoogleAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  exchangeGoogleCode,
  getGoogleOAuthConfig,
  getVerifiedGoogleIdentity,
};
