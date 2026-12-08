const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const prisma = require("../prismaClient");
const { redis } = require("../queue/config");
const authMiddleware = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const { validateAuthBody } = require("../middleware/validation");
const { authLimiter } = require("../middleware/rateLimiter");
const {
  buildGoogleAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  exchangeGoogleCode,
  getGoogleOAuthConfig,
  getVerifiedGoogleIdentity,
} = require("../services/googleOAuth");

const router = express.Router();
const GOOGLE_STATE_TTL_SECONDS = 600;
const GOOGLE_HANDOFF_TTL_SECONDS = 60;
const consumeRedisValue = "local value = redis.call('GET', KEYS[1]); if value then redis.call('DEL', KEYS[1]); end; return value";
const safeUserSelect = {
  id: true,
  email: true,
  plan: true,
  subscriptionStatus: true,
  expiresAt: true,
  createdAt: true,
};

const getFrontendOriginForRedirect = () => {
  try {
    return getGoogleOAuthConfig().frontendOrigin;
  } catch {
    const fallback = process.env.FRONTEND_URL || (process.env.NODE_ENV === "production"
      ? "https://pneoflow.netlify.app"
      : "http://localhost:3000");
    try { return new URL(fallback).origin; } catch { return "https://pneoflow.netlify.app"; }
  }
};

const redirectGoogleError = (res, code) => res.redirect(303,
  `${getFrontendOriginForRedirect()}/login?google_error=${encodeURIComponent(code)}`);

const startGoogleAuthorization = async ({ purpose = "login", userId = null }) => {
  const config = getGoogleOAuthConfig();
  const state = createOAuthState();
  const verifier = createPkceVerifier();
  const saved = await redis.set(
    `oauth:google:state:${state}`,
    JSON.stringify({ verifier, purpose, userId }),
    "EX",
    GOOGLE_STATE_TTL_SECONDS,
    "NX",
  );
  if (saved !== "OK") {
    const error = new Error("Google sign-in could not be started. Please try again.");
    error.statusCode = 503;
    error.code = "google_state_storage_unavailable";
    throw error;
  }
  return buildGoogleAuthorizationUrl({
    config,
    state,
    codeChallenge: createPkceChallenge(verifier),
  });
};

const makeGoogleHandoff = async (user) => {
  const code = crypto.randomBytes(32).toString("base64url");
  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  const saved = await redis.set(
    `oauth:google:handoff:${code}`,
    JSON.stringify({ token, user }),
    "EX",
    GOOGLE_HANDOFF_TTL_SECONDS,
    "NX",
  );
  if (saved !== "OK") throw new Error("Google sign-in could not complete.");
  return code;
};

router.get("/google/url", authLimiter, asyncHandler(async (_req, res) => {
  res.json({ url: await startGoogleAuthorization({}) });
}));

router.post("/google/link", authMiddleware, authLimiter, asyncHandler(async (req, res) => {
  res.json({ url: await startGoogleAuthorization({ purpose: "link", userId: req.user.id }) });
}));

router.get("/google/status", authMiddleware, asyncHandler(async (req, res) => {
  try {
    getGoogleOAuthConfig();
  } catch {
    return res.json({ configured: false, linked: false });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { googleSubject: true } });
    return res.json({ configured: true, linked: Boolean(user?.googleSubject) });
  } catch (error) {
    if (error.code === "P2022") {
      return res.status(503).json({ error: "Google account linking is unavailable until the Google identity migration is applied.", code: "GOOGLE_OAUTH_MIGRATION_REQUIRED" });
    }
    throw error;
  }
}));

router.get("/google/callback", authLimiter, asyncHandler(async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(state)) return redirectGoogleError(res, "invalid_state");

  let storedState;
  try {
    storedState = await redis.eval(consumeRedisValue, 1, `oauth:google:state:${state}`);
  } catch {
    return redirectGoogleError(res, "temporarily_unavailable");
  }
  if (!storedState) return redirectGoogleError(res, "invalid_state");

  let oauthState;
  try { oauthState = JSON.parse(storedState); } catch { return redirectGoogleError(res, "invalid_state"); }
  if (req.query.error) return redirectGoogleError(res, req.query.error === "access_denied" ? "cancelled" : "authentication_failed");
  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code || code.length > 4096) return redirectGoogleError(res, "authentication_failed");

  try {
    const config = getGoogleOAuthConfig();
    const accessToken = await exchangeGoogleCode({ code, verifier: oauthState.verifier, config });
    const identity = await getVerifiedGoogleIdentity(accessToken);
    let user;

    if (oauthState.purpose === "link") {
      if (typeof oauthState.userId !== "string") return redirectGoogleError(res, "authentication_failed");
      user = await prisma.user.findUnique({ where: { id: oauthState.userId }, select: { ...safeUserSelect, googleSubject: true } });
      if (!user) return redirectGoogleError(res, "authentication_failed");
      if (user.email.toLowerCase() !== identity.email) return redirectGoogleError(res, "email_mismatch");
      const subjectOwner = await prisma.user.findUnique({ where: { googleSubject: identity.subject }, select: { id: true } });
      if (subjectOwner && subjectOwner.id !== user.id) return redirectGoogleError(res, "google_account_already_linked");
      if (user.googleSubject && user.googleSubject !== identity.subject) return redirectGoogleError(res, "different_google_account_linked");
      user = await prisma.user.update({ where: { id: user.id }, data: { googleSubject: identity.subject }, select: safeUserSelect });
    } else {
      user = await prisma.user.findUnique({ where: { googleSubject: identity.subject }, select: safeUserSelect });
      if (!user) {
        const existingEmail = await prisma.user.findUnique({ where: { email: identity.email }, select: { id: true } });
        if (existingEmail) return redirectGoogleError(res, "account_link_required");
        const randomPassword = crypto.randomBytes(48).toString("hex");
        try {
          user = await prisma.user.create({
            data: {
              email: identity.email,
              password: await bcrypt.hash(randomPassword, 12),
              googleSubject: identity.subject,
            },
            select: safeUserSelect,
          });
        } catch (error) {
          if (error.code !== "P2002") throw error;
          user = await prisma.user.findUnique({ where: { googleSubject: identity.subject }, select: safeUserSelect });
          if (!user) return redirectGoogleError(res, "account_link_required");
        }
      }
    }

    const handoffCode = await makeGoogleHandoff(user);
    return res.redirect(303, `${config.frontendOrigin}/auth/google/callback?code=${encodeURIComponent(handoffCode)}`);
  } catch (error) {
    console.error("Google OAuth callback failed:", { code: error.code || "google_oauth_error" });
    return redirectGoogleError(res, error.code === "google_email_unverified" ? "email_unverified" : "authentication_failed");
  }
}));

router.post("/google/exchange", authLimiter, asyncHandler(async (req, res) => {
  const code = req.body?.code;
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code)) {
    return res.status(400).json({ error: "Google sign-in could not be completed. Please try again." });
  }
  const handoff = await redis.eval(consumeRedisValue, 1, `oauth:google:handoff:${code}`);
  if (!handoff) return res.status(401).json({ error: "Google sign-in expired. Please try again." });
  let session;
  try { session = JSON.parse(handoff); } catch { return res.status(401).json({ error: "Google sign-in expired. Please try again." }); }
  if (!session?.token || !session?.user?.id) return res.status(401).json({ error: "Google sign-in expired. Please try again." });
  return res.json(session);
}));

router.post(
  "/register",
  authLimiter,
  validateAuthBody({ requireStrongPassword: true }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.validatedBody;
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ error: "Email is already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
      },
    });

    return res.status(201).json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        plan: user.plan,
        subscriptionStatus: user.subscriptionStatus,
        expiresAt: user.expiresAt,
        createdAt: user.createdAt,
      },
    });
  }),
);

router.post(
  "/login",
  authLimiter,
  validateAuthBody(),
  asyncHandler(async (req, res) => {
    const { email, password } = req.validatedBody;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        plan: user.plan,
        subscriptionStatus: user.subscriptionStatus,
        expiresAt: user.expiresAt,
        createdAt: user.createdAt,
      },
    });
  }),
);

router.get(
  "/me",
  authMiddleware,
  asyncHandler(async (req, res) => {
    return res.json({ user: req.user });
  }),
);

module.exports = router;
