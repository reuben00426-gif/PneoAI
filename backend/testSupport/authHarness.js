const http = require("node:http");
const express = require("express");
const prisma = require("../prismaClient");
const { redis } = require("../queue/config");
const router = require("../routes/auth");

const authFields = ["id", "email", "plan", "subscriptionStatus", "expiresAt", "createdAt"];
const project = (user, select) => {
  if (!user) return null;
  if (!select) return { ...user };
  return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, user[key]]));
};

async function createAuthHarness(t, initialUsers = []) {
  const envKeys = ["NODE_ENV", "JWT_SECRET", "FRONTEND_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_CALLBACK_URL"];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NODE_ENV: "test",
    JWT_SECRET: "test-jwt-secret-that-is-never-used-outside-tests",
    FRONTEND_URL: "http://localhost:3000",
    GOOGLE_CLIENT_ID: "test-google-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-only-google-secret",
    GOOGLE_CALLBACK_URL: "http://localhost:5000/auth/google/callback",
  });

  const users = initialUsers.map((user) => ({
    plan: "free",
    subscriptionStatus: "inactive",
    expiresAt: null,
    createdAt: new Date(),
    ...user,
  }));
  const originalMethods = {};
  for (const method of ["findUnique", "create", "update"]) {
    originalMethods[method] = prisma.user[method];
  }
  prisma.user.findUnique = async ({ where, select }) => {
    const user = users.find((candidate) =>
      (where.id !== undefined && candidate.id === where.id) ||
      (where.email !== undefined && candidate.email === where.email) ||
      (where.googleSubject !== undefined && candidate.googleSubject === where.googleSubject),
    );
    return project(user, select);
  };
  prisma.user.create = async ({ data, select }) => {
    if (users.some((user) => user.email === data.email || (data.googleSubject && user.googleSubject === data.googleSubject))) {
      const error = new Error("Unique constraint");
      error.code = "P2002";
      throw error;
    }
    const user = { id: `test-user-${users.length + 1}`, ...data, plan: "free", subscriptionStatus: "inactive", expiresAt: null, createdAt: new Date() };
    users.push(user);
    return project(user, select);
  };
  prisma.user.update = async ({ where, data, select }) => {
    const user = users.find((candidate) => candidate.id === where.id);
    if (!user) throw new Error("User not found");
    if (data.googleSubject && users.some((candidate) => candidate.id !== user.id && candidate.googleSubject === data.googleSubject)) {
      const error = new Error("Unique constraint");
      error.code = "P2002";
      throw error;
    }
    Object.assign(user, data);
    return project(user, select);
  };

  const redisStore = new Map();
  const originalRedis = { set: redis.set, eval: redis.eval };
  redis.set = async (key, value) => {
    if (redisStore.has(key)) return null;
    redisStore.set(key, value);
    return "OK";
  };
  redis.eval = async (_script, _keyCount, key) => {
    const value = redisStore.get(key) || null;
    redisStore.delete(key);
    return value;
  };

  const originalFetch = global.fetch;
  const localFetch = originalFetch;
  let identity = { sub: "google-subject-test", email: "google@example.invalid", email_verified: true };
  const fetchCalls = [];
  global.fetch = async (url, options = {}) => {
    if (String(url).startsWith("http://127.0.0.1:")) return localFetch(url, options);
    fetchCalls.push({ url: String(url), options });
    if (String(url) === "https://oauth2.googleapis.com/token") {
      return { ok: true, json: async () => ({ access_token: "test-google-access-token" }) };
    }
    if (String(url) === "https://openidconnect.googleapis.com/v1/userinfo") {
      return { ok: true, json: async () => ({ ...identity }) };
    }
    throw new Error("Unexpected test network request");
  };

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: "existing-user", email: "existing@example.invalid" }; next(); });
  app.use("/auth", router);
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ error: error.message }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    global.fetch = originalFetch;
    redis.set = originalRedis.set;
    redis.eval = originalRedis.eval;
    for (const method of Object.keys(originalMethods)) prisma.user[method] = originalMethods[method];
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  return {
    base: `http://127.0.0.1:${server.address().port}/auth`,
    users,
    redisStore,
    fetchCalls,
    setIdentity(nextIdentity) { identity = nextIdentity; },
  };
}

module.exports = { authFields, createAuthHarness };
