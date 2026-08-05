/**
 * Rate Limiting Middleware
 * Prevents abuse of endpoints by limiting requests per IP/user
 */
const rateLimit = require("express-rate-limit");

// Use authenticated user id when available, otherwise fall back to Express' computed IP
const userOrIpKey = (req) => req.user?.id || req.ip;

/**
 * General API rate limiter (5 requests per minute per IP)
 * Good for most endpoints
 */
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // limit each IP to 100 requests per windowMs
  message: "Too many requests from this IP, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limit for health checks
    return req.path === "/health";
  },
});

/**
 * Authentication endpoint rate limiter (10 requests per 15 minutes per IP)
 * Stricter to prevent brute force attacks but allows for legitimate retry attempts
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: "Too many login attempts, please try again after 15 minutes",
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Webhook endpoint rate limiter (60 requests per minute per IP)
 * More permissive for webhooks
 */
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60,
  message: "Too many webhook requests, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * WhatsApp endpoint rate limiter (120 requests per minute per IP)
 * Most permissive for external integrations
 */
const whatsappLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 120,
  message: "Too many WhatsApp requests, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * AI endpoint rate limiter (30 requests per minute per user)
 * Uses user ID from authenticated session to rate limit per user
 */
const aiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30,
  keyGenerator: (req) => {
    return userOrIpKey(req);
  },
  message: "Too many AI requests, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Automation execution rate limiter (10 per minute per user)
 * Protects against automation spam
 */
const automationExecuteLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10,
  keyGenerator: (req) => {
    return userOrIpKey(req);
  },
  message: "Too many automation executions, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  apiLimiter,
  authLimiter,
  webhookLimiter,
  whatsappLimiter,
  aiLimiter,
  automationExecuteLimiter,
};
