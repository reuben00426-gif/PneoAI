const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { createAuthHarness } = require("../testSupport/authHarness");

const stateFromStart = async (base) => {
  const response = await fetch(`${base}/google/url`);
  assert.equal(response.status, 200);
  const { url } = await response.json();
  const authorization = new URL(url);
  return { authorization, state: authorization.searchParams.get("state") };
};

test("Google sign-up creates one password-compatible user and exchanges a one-time session", async (t) => {
  const { base, users, redisStore, fetchCalls } = await createAuthHarness(t);
  const { authorization, state } = await stateFromStart(base);
  assert.equal(authorization.origin, "https://accounts.google.com");
  assert.equal(authorization.searchParams.get("client_id"), "test-google-client.apps.googleusercontent.com");
  assert.equal(authorization.searchParams.get("scope"), "openid email profile");
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  assert.ok(redisStore.has(`oauth:google:state:${state}`));

  const callback = await fetch(`${base}/google/callback?state=${state}&code=authorization-code`, { redirect: "manual" });
  assert.equal(callback.status, 303);
  const redirect = new URL(callback.headers.get("location"));
  assert.equal(redirect.origin, "http://localhost:3000");
  assert.equal(redirect.pathname, "/auth/google/callback");
  assert.equal(users.length, 1);
  assert.equal(users[0].email, "google@example.invalid");
  assert.equal(users[0].googleSubject, "google-subject-test");
  assert.ok(users[0].password);

  const handoffCode = redirect.searchParams.get("code");
  const exchanged = await fetch(`${base}/google/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: handoffCode }),
  });
  assert.equal(exchanged.status, 200);
  const session = await exchanged.json();
  assert.equal(jwt.verify(session.token, process.env.JWT_SECRET).userId, users[0].id);
  assert.equal(session.user.email, "google@example.invalid");
  assert.equal(fetchCalls.length, 2);
  assert.doesNotMatch(authorization.href, /test-only-google-secret/);
  assert.doesNotMatch(JSON.stringify(session), /test-only-google-secret|test-google-access-token/);

  const replay = await fetch(`${base}/google/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: handoffCode }),
  });
  assert.equal(replay.status, 401);
});
