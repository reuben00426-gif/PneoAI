const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { createAuthHarness } = require("../testSupport/authHarness");

test("email/password registration and login continue using the existing JWT session", async (t) => {
  const { base, users } = await createAuthHarness(t);
  const registration = await fetch(`${base}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: " Password.User@Example.invalid ", password: "long-enough-test-password" }),
  });
  assert.equal(registration.status, 201);
  assert.equal(users[0].email, "password.user@example.invalid");
  assert.notEqual(users[0].password, "long-enough-test-password");

  const login = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "password.user@example.invalid", password: "long-enough-test-password" }),
  });
  assert.equal(login.status, 200);
  const session = await login.json();
  assert.equal(jwt.verify(session.token, process.env.JWT_SECRET).userId, users[0].id);
  assert.equal(session.user.email, users[0].email);

  const wrongPassword = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "password.user@example.invalid", password: "wrong-password" }),
  });
  assert.equal(wrongPassword.status, 401);
});
