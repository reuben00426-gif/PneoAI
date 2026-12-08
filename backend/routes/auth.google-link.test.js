const assert = require("node:assert/strict");
const test = require("node:test");
const { createAuthHarness } = require("../testSupport/authHarness");

const start = async (base) => {
  const response = await fetch(`${base}/google/url`);
  const { url } = await response.json();
  return new URL(url).searchParams.get("state");
};

const callCallback = (base, state) => fetch(
  `${base}/google/callback?state=${state}&code=authorization-code`,
  { redirect: "manual" },
);

test("a verified Google email matching an existing password account requires authenticated linking", async (t) => {
  const existing = { id: "existing-user", email: "google@example.invalid", password: "existing-hash" };
  const { base, users } = await createAuthHarness(t, [existing]);
  const state = await start(base);
  const response = await callCallback(base, state);
  assert.equal(response.status, 303);
  assert.match(response.headers.get("location"), /google_error=account_link_required/);
  assert.equal(users.length, 1);
  assert.equal(users[0].googleSubject, undefined);
});

test("an authenticated password session links only the same verified Google email", async (t) => {
  const existing = { id: "existing-user", email: "google@example.invalid", password: "existing-hash" };
  const { base, users } = await createAuthHarness(t, [existing]);
  const startResponse = await fetch(`${base}/google/link`, { method: "POST" });
  assert.equal(startResponse.status, 200);
  const { url } = await startResponse.json();
  const state = new URL(url).searchParams.get("state");

  const callback = await callCallback(base, state);
  assert.equal(callback.status, 303);
  const redirect = new URL(callback.headers.get("location"));
  assert.equal(redirect.pathname, "/auth/google/callback");
  assert.equal(users.length, 1);
  assert.equal(users[0].googleSubject, "google-subject-test");

  const exchange = await fetch(`${base}/google/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: redirect.searchParams.get("code") }),
  });
  assert.equal(exchange.status, 200);
  assert.equal((await exchange.json()).user.id, "existing-user");
});

test("Google identity already linked to another user is rejected", async (t) => {
  const { base, users } = await createAuthHarness(t, [
    { id: "existing-user", email: "google@example.invalid", password: "existing-hash" },
    { id: "other-user", email: "other@example.invalid", password: "other-hash", googleSubject: "google-subject-test" },
  ]);
  const startResponse = await fetch(`${base}/google/link`, { method: "POST" });
  const { url } = await startResponse.json();
  const state = new URL(url).searchParams.get("state");
  const callback = await callCallback(base, state);
  assert.equal(callback.status, 303);
  assert.match(callback.headers.get("location"), /google_account_already_linked/);
  assert.equal(users[0].googleSubject, undefined);
});

test("unverified Google email cannot create or link an account", async (t) => {
  const { base, users, setIdentity } = await createAuthHarness(t);
  setIdentity({ sub: "unverified-subject", email: "unverified@example.invalid", email_verified: false });
  const state = await start(base);
  const callback = await callCallback(base, state);
  assert.equal(callback.status, 303);
  assert.match(callback.headers.get("location"), /google_error=email_unverified/);
  assert.equal(users.length, 0);
});
