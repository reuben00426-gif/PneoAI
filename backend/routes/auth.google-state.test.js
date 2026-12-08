const assert = require("node:assert/strict");
const test = require("node:test");
const { createAuthHarness } = require("../testSupport/authHarness");

const start = async (base) => {
  const response = await fetch(`${base}/google/url`);
  const { url } = await response.json();
  return new URL(url).searchParams.get("state");
};

test("invalid and expired OAuth state are rejected and cancelled consent is handled safely", async (t) => {
  const { base } = await createAuthHarness(t);
  const invalid = await fetch(`${base}/google/callback?state=${"A".repeat(43)}&code=authorization-code`, { redirect: "manual" });
  assert.equal(invalid.status, 303);
  assert.match(invalid.headers.get("location"), /google_error=invalid_state/);

  const cancelledState = await start(base);
  const cancelled = await fetch(`${base}/google/callback?state=${cancelledState}&error=access_denied`, { redirect: "manual" });
  assert.equal(cancelled.status, 303);
  assert.match(cancelled.headers.get("location"), /google_error=cancelled/);

  const expired = await fetch(`${base}/google/callback?state=${"B".repeat(43)}&code=authorization-code`, { redirect: "manual" });
  assert.equal(expired.status, 303);
  assert.match(expired.headers.get("location"), /google_error=invalid_state/);
});
