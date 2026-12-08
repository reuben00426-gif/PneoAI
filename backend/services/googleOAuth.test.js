const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildGoogleAuthorizationUrl,
  createPkceChallenge,
  createPkceVerifier,
  exchangeGoogleCode,
  getGoogleOAuthConfig,
  getVerifiedGoogleIdentity,
} = require("./googleOAuth");

const baseEnv = {
  NODE_ENV: "production",
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "server-only-secret",
  GOOGLE_CALLBACK_URL: "https://api.example.invalid/auth/google/callback",
  FRONTEND_URL: "https://pneoflow.netlify.app",
};

test("Google OAuth configuration requires HTTPS callback and keeps frontend origin fixed", () => {
  const config = getGoogleOAuthConfig(baseEnv);
  assert.equal(config.frontendOrigin, "https://pneoflow.netlify.app");
  assert.equal(config.callbackUrl, baseEnv.GOOGLE_CALLBACK_URL);
  assert.throws(() => getGoogleOAuthConfig({ ...baseEnv, GOOGLE_CALLBACK_URL: "http://api.example.invalid/auth/google/callback" }));
  assert.throws(() => getGoogleOAuthConfig({ ...baseEnv, GOOGLE_CALLBACK_URL: "https://api.example.invalid/redirect?next=https://evil.invalid" }));
  assert.throws(() => getGoogleOAuthConfig({ ...baseEnv, FRONTEND_URL: "http://pneoflow.netlify.app" }));
});

test("authorization URL uses OpenID scopes, server state and PKCE", () => {
  const config = getGoogleOAuthConfig(baseEnv);
  const verifier = createPkceVerifier();
  const challenge = createPkceChallenge(verifier);
  const url = new URL(buildGoogleAuthorizationUrl({ config, state: "random-state", codeChallenge: challenge }));
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("state"), "random-state");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), challenge);
  assert.equal(url.searchParams.has("client_secret"), false);
});

test("authorization code exchange sends PKCE and rejects provider errors without returning secrets", async () => {
  let request;
  const accessToken = await exchangeGoogleCode({
    code: "authorization-code",
    verifier: "pkce-verifier",
    config: getGoogleOAuthConfig(baseEnv),
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ access_token: "short-lived-access-token" }) };
    },
  });
  assert.equal(accessToken, "short-lived-access-token");
  assert.equal(request.url, "https://oauth2.googleapis.com/token");
  assert.equal(new URLSearchParams(request.options.body).get("code_verifier"), "pkce-verifier");
  assert.equal(new URLSearchParams(request.options.body).get("client_secret"), "server-only-secret");

  await assert.rejects(exchangeGoogleCode({
    code: "bad-code", verifier: "v", config: getGoogleOAuthConfig(baseEnv),
    fetchImpl: async () => ({ ok: false, json: async () => ({ error: "invalid_grant", error_description: "private upstream details" }) }),
  }), (error) => error.code === "google_code_exchange_failed" && !error.message.includes("private upstream details"));
});

test("userinfo requires a verified email and returns only account identity fields", async () => {
  const identity = await getVerifiedGoogleIdentity("access-token", async (_url, options) => {
    assert.equal(options.headers.Authorization, "Bearer access-token");
    return { ok: true, json: async () => ({ sub: "google-sub", email: " Person@Example.invalid ", email_verified: true, name: "Not persisted" }) };
  });
  assert.deepEqual(identity, { subject: "google-sub", email: "person@example.invalid" });
  await assert.rejects(getVerifiedGoogleIdentity("access-token", async () => ({ ok: true, json: async () => ({ sub: "google-sub", email: "p@example.invalid", email_verified: false }) })), { code: "google_email_unverified" });
});
